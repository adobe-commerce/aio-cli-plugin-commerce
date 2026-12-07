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

import { chmod, mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";

import {
  ProjectDraft,
  ensureYamlNode,
} from "@adobe/aio-cli-lib-commerce/project";
import { describe, expect, it } from "vite-plus/test";
import { YAMLMap, YAMLSeq } from "yaml";

import { makeProject, modeOf } from "#test/project/project.test-utils";

describe("ProjectDraft package.json", () => {
  it("keeps the indent, line ending and field order, sorts the dependency maps, and reads back the staged text", async () => {
    const original = [
      "{",
      '\t"name": "app",',
      '\t"dependencies": {',
      '\t\t"zod": "^3.0.0"',
      "\t},",
      '\t"devDependencies": {',
      '\t\t"vitest": "^2.0.0",',
      '\t\t"typescript": "^5.0.0"',
      "\t},",
      '\t"private": true',
      "}",
      "",
    ].join("\r\n");

    const root = await makeProject({ "package.json": original });

    const draft = new ProjectDraft(root);

    await draft.editPackageJson((pkg) => {
      pkg.dependencies = { ...pkg.dependencies, "@adobe/x": "^1.0.0" };
      pkg.type = "module";

      delete pkg.private;
    });

    const edited = [
      "{",
      '\t"name": "app",',
      '\t"dependencies": {',
      '\t\t"@adobe/x": "^1.0.0",',
      '\t\t"zod": "^3.0.0"',
      "\t},",
      '\t"devDependencies": {',
      '\t\t"typescript": "^5.0.0",',
      '\t\t"vitest": "^2.0.0"',
      "\t},",
      '\t"type": "module"',
      "}",
      "",
    ].join("\r\n");

    expect(draft.changes()).toStrictEqual([
      { path: "package.json", kind: "updated" },
    ]);

    await expect(draft.read("package.json")).resolves.toBe(edited);

    await expect(
      readFile(path.join(root, "package.json"), "utf-8")
    ).resolves.toBe(original);

    await draft.commit();

    await expect(
      readFile(path.join(root, "package.json"), "utf-8")
    ).resolves.toBe(edited);

    expect(draft.changes()).toStrictEqual([]);
  });

  it("creates package.json when there is none", async () => {
    const root = await makeProject();
    const draft = new ProjectDraft(root);

    await draft.editPackageJson((pkg) => {
      pkg.name = "app";
    });

    expect(draft.changes()).toStrictEqual([
      { path: "package.json", kind: "created" },
    ]);

    await draft.commit();

    await expect(
      readFile(path.join(root, "package.json"), "utf-8")
    ).resolves.toBe('{\n  "name": "app"\n}\n');
  });

  it("stages nothing when the edit changes no value", async () => {
    const root = await makeProject({
      "package.json": '{"name": "app", "private": true}',
    });

    const draft = new ProjectDraft(root);

    await draft.editPackageJson((pkg) => {
      pkg.name = "app";
    });

    expect(draft.changes()).toStrictEqual([]);
  });

  it.each([["{"], ["[]"], ['{"dependencies": {"zod": 3}}'], ['{"name": 1}']])(
    "refuses package.json %s",
    async (content) => {
      const draft = new ProjectDraft(
        await makeProject({ "package.json": content })
      );

      await expect(draft.readPackageJson()).rejects.toMatchObject({
        code: "invalid-project-file",
        details: { path: "package.json" },
      });
    }
  );
});

describe("ProjectDraft files", () => {
  it.each([["../elsewhere.txt"], ["/elsewhere.txt"], ["."]])(
    "refuses the path %s outside the project",
    async (outside) => {
      const draft = new ProjectDraft(await makeProject());

      await expect(draft.read(outside)).rejects.toMatchObject({
        code: "path-outside-project",
      });
    }
  );

  it("reads staged content and leaves the disk alone until commit", async () => {
    const root = await makeProject({
      "run.sh": "echo 1\n",
      "old.txt": "old\n",
    });

    const draft = new ProjectDraft(root);

    await draft.write(path.join(root, "run.sh"), "echo 2\n");

    await draft.delete("old.txt");

    await expect(draft.read("run.sh")).resolves.toBe("echo 2\n");

    await expect(draft.read("old.txt")).resolves.toBeUndefined();

    await expect(readFile(path.join(root, "run.sh"), "utf-8")).resolves.toBe(
      "echo 1\n"
    );
  });

  it("commits writes, deletions and new folders, keeping a file's mode", async () => {
    const root = await makeProject({
      "run.sh": "echo 1\n",
      "old.txt": "old\n",
    });

    await chmod(path.join(root, "run.sh"), 0o755);

    const draft = new ProjectDraft(root);

    await draft.write("run.sh", "echo 2\n");

    await draft.write("deep/new.txt", "new\n");

    await draft.delete("old.txt");

    await expect(draft.commit()).resolves.toStrictEqual([
      { path: "run.sh", kind: "updated" },
      { path: "deep/new.txt", kind: "created" },
      { path: "old.txt", kind: "deleted" },
    ]);

    await expect(readFile(path.join(root, "run.sh"), "utf-8")).resolves.toBe(
      "echo 2\n"
    );

    await expect(modeOf(path.join(root, "run.sh"))).resolves.toBe("755");

    await expect(
      readFile(path.join(root, "deep/new.txt"), "utf-8")
    ).resolves.toBe("new\n");

    await expect(stat(path.join(root, "old.txt"))).rejects.toMatchObject({
      code: "ENOENT",
    });
  });

  it("finds the nearest folder with a package.json", async () => {
    const root = await makeProject({ "package.json": "{}" });

    await mkdir(path.join(root, "src/deep"), { recursive: true });

    expect(ProjectDraft.findRoot(path.join(root, "src/deep"))).toBe(root);
  });
});

describe("ProjectDraft YAML", () => {
  it("keeps comments and adds a missing map with its comment and a blank line", async () => {
    const original = [
      "# The app's config",
      "application:",
      "  actions: actions # where actions live",
      "",
    ].join("\n");

    const root = await makeProject({ "app.config.yaml": original });

    const draft = new ProjectDraft(root);

    await draft.editYaml("app.config.yaml", (doc) => {
      const extensions = ensureYamlNode(doc, ["extensions"], new YAMLMap(), {
        comment: "Added by aio commerce",
        blankLineBefore: true,
      });

      extensions.set("commerce", "yes");
    });

    await expect(draft.read("app.config.yaml")).resolves.toBe(
      [
        "# The app's config",
        "application:",
        "  actions: actions # where actions live",
        "",
        "# Added by aio commerce",
        "extensions:",
        "  commerce: yes",
        "",
      ].join("\n")
    );
  });

  it("fills a key with an empty value and creates the keys that lead to a node", async () => {
    const root = await makeProject({ "app.config.yaml": "hooks:\n" });

    const draft = new ProjectDraft(root);

    await draft.editYaml("app.config.yaml", (doc) => {
      ensureYamlNode(doc, ["hooks"], new YAMLMap()).set(
        "pre-app-build",
        "build"
      );

      ensureYamlNode(doc, ["runtime", "actions"], new YAMLSeq()).add("main");
    });

    await expect(draft.read("app.config.yaml")).resolves.toBe(
      [
        "hooks:",
        "  pre-app-build: build",
        "runtime:",
        "  actions:",
        "    - main",
        "",
      ].join("\n")
    );
  });

  it("returns an existing node and stages nothing when the edit changes no value", async () => {
    const root = await makeProject({
      "app.config.yaml": "hooks: {a: b}  # kept\n",
    });

    const draft = new ProjectDraft(root);

    const size = await draft.editYaml(
      "app.config.yaml",
      (doc) => ensureYamlNode(doc, ["hooks"], new YAMLMap()).items.length
    );

    expect(size).toBe(1);
    expect(draft.changes()).toStrictEqual([]);
  });

  it.each([["hooks: [a]\n"], ["hooks: [\n"]])(
    "refuses %j with the file's path",
    async (content) => {
      const draft = new ProjectDraft(
        await makeProject({ "app.config.yaml": content })
      );

      await expect(
        draft.editYaml("app.config.yaml", (doc) =>
          ensureYamlNode(doc, ["hooks"], new YAMLMap())
        )
      ).rejects.toMatchObject({
        code: "invalid-project-file",
        details: { path: "app.config.yaml" },
      });
    }
  );
});
