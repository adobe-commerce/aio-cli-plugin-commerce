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
import * as v from "valibot";
import { isMap, isSeq, parseDocument, YAMLMap } from "yaml";

import { CommandError } from "#errors";
import {
  invalidProjectFile,
  readOptionalFile,
  writeFileAtomic,
} from "#project/files";

import type { PackageJson } from "type-fest";
import type { Document, YAMLSeq } from "yaml";

/** A file read so far. `undefined` content means the file doesn't exist. */
interface StagedFile {
  path: string;
  before: string | undefined;
  after: string | undefined;
}

/** package.json as `@npmcli/package-json` holds it. */
interface StagedPackageJson {
  /** The file, or `undefined` while the project has none. */
  file: NpmPackageJson | undefined;
  /** How an edit changed it since it was loaded or committed. */
  change: "created" | "updated" | undefined;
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

const errorCodeSchema = v.object({ code: v.string() });

/**
 * Loads the package.json in `root` with `@npmcli/package-json`, or none when the file doesn't exist.
 *
 * @throws {CommandError} `invalid-project-file` if it isn't JSON or a checked field has the wrong type.
 */
const loadPackageJson = async (root: string) => {
  let file: NpmPackageJson;

  try {
    file = await NpmPackageJson.load(root);
  } catch (error) {
    const failed = v.safeParse(errorCodeSchema, error);
    const code = failed.success ? failed.output.code : undefined;

    if (code === "ENOENT") {
      return { file: undefined, change: undefined };
    }

    if (code === "EJSONPARSE") {
      throw invalidProjectFile("package.json", stringifyError(error), error);
    }

    throw error;
  }

  const checked = v.safeParse(packageJsonSchema, file.content);

  if (!checked.success) {
    const error = new CommerceSdkValidationError(
      "A field has the wrong type.",
      { issues: checked.issues }
    );

    throw invalidProjectFile("package.json", stringifyError(error), error);
  }

  return { file, change: undefined };
};

/**
 * The map or sequence at `path` of a YAML document, created with the keys that lead to it when it
 * is missing. A key with an empty value, such as `hooks:` alone, counts as missing.
 *
 * @param doc - The document, edited in place.
 * @param path - The keys that lead to the node.
 * @param empty - The node to insert when it is missing, `new YAMLMap()` or `new YAMLSeq()`. Its
 * kind is the kind the node must have.
 * @param decoration - The comment line and the blank line above the key of a node it creates. A
 * node that exists stays as the user wrote it.
 *
 * @throws {CommandError} `invalid-project-file` if the node at `path` is of another kind.
 */
export const ensureYamlNode = <T extends YAMLMap | YAMLSeq>(
  doc: Document,
  path: string[],
  empty: T,
  decoration: { comment?: string; blankLineBefore?: boolean } = {}
) => {
  const hasKind = (node: unknown): node is T =>
    isMap(empty) ? isMap(node) : isSeq(node);

  // An empty value reads as null.
  const node = doc.getIn(path);

  if (hasKind(node)) {
    return node;
  }

  if (node !== undefined && node !== null) {
    throw new CommandError({
      code: "invalid-project-file",
      message: `Expected a ${isMap(empty) ? "map" : "sequence"} at ${path.join(".")}.`,
    });
  }

  if (node === null) {
    doc.deleteIn(path);
  }

  const pair = doc.createPair(path.at(-1), empty);

  pair.key.spaceBefore = decoration.blankLineBefore;

  pair.key.commentBefore =
    decoration.comment === undefined ? undefined : ` ${decoration.comment}`;

  if (path.length === 1) {
    doc.add(pair);
  } else {
    doc.addIn(path.slice(0, -1), pair);
  }

  return empty;
};

/**
 * A project's files as one unit of work. Each file is read from disk once, on first use, and every
 * read and edit after that sees the staged content. Nothing touches the disk before
 * {@link ProjectDraft.commit}. Paths are relative to the root; an absolute path inside the root is
 * accepted too. package.json goes through {@link ProjectDraft.readPackageJson} and
 * {@link ProjectDraft.editPackageJson} only, which `@npmcli/package-json` reads and saves.
 */
export class ProjectDraft {
  /** The project's folder, absolute. */
  readonly root: string;
  /** Each file read so far, by its path relative to the root. */
  readonly #files = new Map<string, StagedFile>();
  #packageJson?: StagedPackageJson;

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
    this.#packageJson ??= await loadPackageJson(this.root);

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

    staged.change ??= staged.file === undefined ? "created" : "updated";
    staged.file = file;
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

  /**
   * The files whose staged content differs from the disk: the other files in the order they were
   * first read, then package.json.
   */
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

    if (this.#packageJson?.change !== undefined) {
      changes.push({ path: "package.json", kind: this.#packageJson.change });
    }

    return changes;
  }

  /**
   * Writes the staged changes and returns them; {@link ProjectDraft.changes} is empty after it. It
   * creates missing folders and writes each file through a temp file and a rename, so no reader
   * sees half a file, and an existing file keeps its mode. package.json is saved by
   * `@npmcli/package-json`. It is not a transaction: when one file fails, the others may be written.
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

    const staged = this.#packageJson;

    if (staged?.change !== undefined) {
      await staged.file?.save();

      staged.change = undefined;
    }

    return changes;
  }
}
