/*
 * Copyright 2026 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import nodePath from "node:path";
import { isDeepStrictEqual } from "node:util";

import {
  CommerceSdkValidationError,
  stringifyError,
} from "@adobe/aio-commerce-lib-core/error";
import NpmPackageJson from "@npmcli/package-json";
import type { PackageJson } from "type-fest";
import * as v from "valibot";
import { YAMLMap, parseDocument } from "yaml";
import type { Document } from "yaml";

import { CommandError } from "#errors";
import {
  invalidProjectFile,
  readOptionalFile,
  writeFileAtomic,
} from "#project/files";

/** A file read so far. `undefined` content means the file doesn't exist. */
interface StagedFile {
  path: string;
  before: string | undefined;
  after: string | undefined;
}

const packagesSchema = v.optional(v.record(v.string(), v.string()));

/** The fields of a package.json that are checked; the others keep type-fest's types unchecked. */
const packageJsonSchema = v.pipe(
  v.unknown(),
  v.check((input) => !Array.isArray(input), "Expected a JSON object."),
  v.looseObject({
    name: v.optional(v.string()),
    version: v.optional(v.string()),
    type: v.optional(v.string()),
    dependencies: packagesSchema,
    devDependencies: packagesSchema,
    peerDependencies: packagesSchema,
    optionalDependencies: packagesSchema,
    scripts: packagesSchema,
  })
);

const hasPackageJson = (folder: string) =>
  existsSync(nodePath.join(folder, "package.json"));

/**
 * Parses package.json with `@npmcli/package-json`, which keeps its indent and line ending.
 *
 * @throws {CommandError} `invalid-project-file` if it isn't JSON or a checked field has the wrong type.
 */
const parsePackageJson = (content: string) => {
  let file: NpmPackageJson;

  try {
    file = new NpmPackageJson().fromJSON(content);
  } catch (error) {
    throw invalidProjectFile("package.json", stringifyError(error), error);
  }

  const checked = v.safeParse(packageJsonSchema, file.content);

  if (!checked.success) {
    const error = new CommerceSdkValidationError(
      "A field has the wrong type.",
      { issues: checked.issues }
    );

    throw invalidProjectFile("package.json", stringifyError(error), error);
  }

  return file;
};

// `@npmcli/package-json` reads a file's indent and line ending into these symbols, and writes
// them back when it saves.
const INDENT = Symbol.for("indent");
const NEWLINE = Symbol.for("newline");

/**
 * The text of package.json as `@npmcli/package-json` saves it: with the indent and line ending it
 * read, two spaces and LF for a new file.
 */
const formatPackageJson = ({ content }: NpmPackageJson) => {
  const format = { [INDENT]: "  ", [NEWLINE]: "\n", ...content };

  return `${JSON.stringify(content, null, format[INDENT])}\n`.replaceAll(
    "\n",
    format[NEWLINE]
  );
};

/**
 * A project's files as one unit of work. Each file is read from disk once, on first use, and every
 * read and edit after that sees the staged content. Nothing touches the disk before
 * {@link ProjectDraft.commit}. Paths are relative to the root; an absolute path inside the root is
 * accepted too. package.json is edited through {@link ProjectDraft.editPackageJson}, and
 * {@link ProjectDraft.read} returns its staged text.
 */
export class ProjectDraft {
  /** The project's folder, absolute. */
  readonly root: string;
  /** Each file read so far, by its path relative to the root. */
  readonly #files = new Map<string, StagedFile>();
  /** package.json, parsed on first use; `file` is `undefined` while the project has none. */
  #packageJson?: { file: NpmPackageJson | undefined };

  constructor(root: string) {
    this.root = nodePath.resolve(root);
  }

  /**
   * The nearest folder from `from` up to the filesystem root that has a package.json, or
   * `undefined` when there is none. It doesn't stop at a monorepo's boundary.
   *
   * @param from - Where to start, the working directory by default.
   */
  static findRoot(from = process.cwd()) {
    let folder = nodePath.resolve(from);

    while (!hasPackageJson(folder) && nodePath.dirname(folder) !== folder) {
      folder = nodePath.dirname(folder);
    }

    return hasPackageJson(folder) ? folder : undefined;
  }

  /**
   * The staged file at `path`, read from disk the first time.
   *
   * @throws {CommandError} `path-outside-project` if the path resolves outside the root.
   */
  async #file(path: string) {
    const key = nodePath.relative(this.root, nodePath.resolve(this.root, path));

    if (
      key === "" ||
      key === ".." ||
      key.startsWith(`..${nodePath.sep}`) ||
      nodePath.isAbsolute(key)
    ) {
      throw new CommandError({
        code: "path-outside-project",
        message: `${path} is outside the project at ${this.root}.`,
      });
    }

    let file = this.#files.get(key);

    if (file === undefined) {
      const content = await readOptionalFile(nodePath.join(this.root, key));

      file = { path: key, before: content, after: content };

      this.#files.set(key, file);
    }

    return file;
  }

  /**
   * The staged content of a file, or `undefined` when it doesn't exist.
   *
   * @param path - The file.
   */
  async read(path: string) {
    const file = await this.#file(path);

    return file.after;
  }

  /**
   * Stages new content for a file, which is created when it doesn't exist.
   *
   * @param path - The file.
   * @param content - Its new content.
   */
  async write(path: string, content: string) {
    const file = await this.#file(path);

    file.after = content;
  }

  /**
   * Stages the deletion of a file.
   *
   * @param path - The file.
   */
  async delete(path: string) {
    const file = await this.#file(path);

    file.after = undefined;
  }

  async #loadPackageJson() {
    if (this.#packageJson === undefined) {
      const content = await this.read("package.json");

      this.#packageJson = {
        file: content === undefined ? undefined : parsePackageJson(content),
      };
    }

    return this.#packageJson;
  }

  /**
   * The staged package.json, or `undefined` when there is none. It checks that the file is a JSON
   * object, that `name`, `version` and `type` are strings, and that `dependencies`,
   * `devDependencies`, `peerDependencies`, `optionalDependencies` and `scripts` map names to
   * strings. Other fields are not checked.
   *
   * @throws {CommandError} `invalid-project-file` if it isn't JSON or a checked field has the wrong type.
   */
  async readPackageJson() {
    const { file } = await this.#loadPackageJson();
    const content: PackageJson | undefined = file?.content;

    return content;
  }

  /**
   * Edits package.json, which starts as `{}` when there is none. When a value changed,
   * `@npmcli/package-json` sorts the dependency maps as npm does; the order of the other fields,
   * the indent and the line ending stay.
   *
   * @param edit - Changes the fields of its argument in place.
   *
   * @throws {CommandError} `invalid-project-file` if the file isn't JSON or a checked field has the
   * wrong type.
   */
  async editPackageJson(edit: (pkg: PackageJson) => void) {
    const staged = await this.#loadPackageJson();
    const file = staged.file ?? (await NpmPackageJson.create(this.root));
    const before = structuredClone(file.content);

    edit(file.content);

    if (isDeepStrictEqual(before, structuredClone(file.content))) {
      return;
    }

    // update() sorts the dependency maps, as npm does when it writes them.
    file.update(file.content);

    staged.file = file;

    await this.write("package.json", formatPackageJson(file));
  }

  /**
   * Edits a YAML file with the `yaml` Document API, which keeps its comments and order. An absent
   * or empty file starts as an empty map. The file is staged only when the document's value
   * changed, so an edit that changes nothing keeps it byte for byte. Long values are never folded.
   *
   * @param path - The file.
   * @param edit - Changes the document in place.
   *
   * @returns What `edit` returns.
   * @throws {CommandError} `invalid-project-file` if the file isn't valid YAML, or a node that
   * {@link ensureYamlNode} looks for has another kind.
   */
  async editYaml<T>(path: string, edit: (doc: Document) => T) {
    const doc: Document = parseDocument((await this.read(path)) ?? "", {
      keepSourceTokens: true,
    });

    const [parseError] = doc.errors;

    if (parseError !== undefined) {
      throw invalidProjectFile(path, parseError.message, parseError);
    }

    doc.contents ??= new YAMLMap();

    const before = JSON.stringify(doc.toJS());
    let result: T;

    try {
      result = edit(doc);
    } catch (error) {
      // ensureYamlNode can't know the file it edits.
      if (
        error instanceof CommandError &&
        error.code === "invalid-project-file" &&
        error.details === undefined
      ) {
        throw invalidProjectFile(path, error.message, error);
      }

      throw error;
    }

    if (JSON.stringify(doc.toJS()) !== before) {
      await this.write(path, doc.toString({ indent: 2, lineWidth: 0 }));
    }

    return result;
  }

  /** The files whose staged content differs from the disk, in the order they were first read. */
  changes() {
    const changes: { path: string; kind: "created" | "updated" | "deleted" }[] =
      [];

    for (const { path, before, after } of this.#files.values()) {
      if (before === undefined && after !== undefined) {
        changes.push({ path, kind: "created" });
      } else if (before !== undefined && after === undefined) {
        changes.push({ path, kind: "deleted" });
      } else if (before !== after) {
        changes.push({ path, kind: "updated" });
      }
    }

    return changes;
  }

  /**
   * Writes the staged changes and returns them; {@link ProjectDraft.changes} is empty after it. It
   * creates missing folders and writes each file through a temp file and a rename, so no reader
   * sees half a file, and an existing file keeps its mode. It is not a transaction: when one file
   * fails, the others may be written.
   */
  async commit() {
    const changes = this.changes();

    await Promise.all(
      [...this.#files.values()].map(async (file) => {
        if (file.before === file.after) {
          return;
        }

        const target = nodePath.join(this.root, file.path);

        if (file.after === undefined) {
          await rm(target, { force: true });
        } else {
          await mkdir(nodePath.dirname(target), { recursive: true });

          await writeFileAtomic(target, file.after);
        }

        file.before = file.after;
      })
    );

    return changes;
  }
}
