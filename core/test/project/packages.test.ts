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

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  detectPackageManager,
  findInstalledPackage,
  findMissingPackages,
} from "@adobe/aio-cli-lib-commerce/project";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { makeProject } from "#test/project/project.test-utils";

/** The fake npm, pnpm, yarn and bun, which record how they were run. */
const FAKE_BIN = fileURLToPath(
  new URL("../fixtures/project/bin", import.meta.url)
);

/** A package.json of an installed package. */
const installed = (name: string, version: string) =>
  JSON.stringify({ name, version });

describe(detectPackageManager, () => {
  let record: string;

  beforeEach(async () => {
    record = path.join(await makeProject(), "record.txt");

    vi.stubEnv("PATH", `${FAKE_BIN}${path.delimiter}${process.env.PATH ?? ""}`);

    vi.stubEnv("PM_RECORD", record);

    vi.stubEnv("AIO_LOG_LEVEL", "debug");

    vi.stubEnv("DEBUG", "*");

    // pnpm sets it for the tests, and it would name the package manager.
    vi.stubEnv("npm_config_user_agent", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["pnpm-lock.yaml", "pnpm", ["pnpm", "add", "zod@^3"], ["pnpm", "i"]],
    ["package-lock.json", "npm", ["npm", "i", "zod@^3"], ["npm", "i"]],
    ["yarn.lock", "yarn", ["yarn", "add", "zod@^3"], ["yarn", "install"]],
    ["bun.lock", "bun", ["bun", "add", "zod@^3"], ["bun", "install"]],
  ])(
    "takes %s as %s, and runs it in the project without aio's log variables",
    async (lockFile, name, add, install) => {
      const root = await makeProject({ "package.json": "{}", [lockFile]: "" });

      const manager = await detectPackageManager(root, { stopAt: root });

      const header = [root, "AIO_LOG_LEVEL=unset DEBUG=unset"];

      expect(manager.name).toBe(name);
      expect(manager.runScriptCommand("build")).toBe(`${name} run build`);

      await manager.add(["zod@^3"]);

      await expect(readFile(record, "utf-8")).resolves.toBe(
        [add[0], ...header, ...add.slice(1), ""].join("\n")
      );

      await manager.install();

      await expect(readFile(record, "utf-8")).resolves.toBe(
        [install[0], ...header, ...install.slice(1), ""].join("\n")
      );
    }
  );

  it.each([
    [undefined, "npm"],
    ["yarn/1.22.22 npm/? node/v24.0.0 darwin arm64", "yarn"],
  ])(
    "without a lock file, takes the user agent %j as %s",
    async (agent, name) => {
      vi.stubEnv("npm_config_user_agent", agent);

      const root = await makeProject();

      await expect(
        detectPackageManager(root, { stopAt: root })
      ).resolves.toMatchObject({ name });
    }
  );

  it("refuses a package manager it doesn't support", async () => {
    const root = await makeProject({ "deno.lock": "" });

    await expect(
      detectPackageManager(root, { stopAt: root })
    ).rejects.toMatchObject({
      code: "unsupported-package-manager",
      details: { packageManager: "deno" },
    });
  });

  it("reports a failed install with the command and its exit code", async () => {
    vi.stubEnv("PM_EXIT", "3");

    const root = await makeProject({ "pnpm-lock.yaml": "" });

    const manager = await detectPackageManager(root, { stopAt: root });

    await expect(manager.add(["zod@^3"])).rejects.toMatchObject({
      code: "install-failed",
      details: { command: "pnpm", args: ["add", "zod@^3"], exitCode: 3 },
      next: [{ command: ["pnpm", "add", "zod@^3"] }],
    });
  });
});

describe(findInstalledPackage, () => {
  it("resolves a package from the folder and the folders above it", async () => {
    const root = await makeProject({
      "node_modules/zod/package.json": installed("zod", "3.2.1"),
      "src/index.ts": "",
    });

    expect(findInstalledPackage(path.join(root, "src"), "zod")).toStrictEqual({
      version: "3.2.1",
      packageJsonPath: path.join(root, "node_modules/zod/package.json"),
    });

    expect(findInstalledPackage(root, "valibot-not-installed")).toBeUndefined();
  });
});

describe(findMissingPackages, () => {
  it("lists the packages not installed or outside their declared range, prereleases included", async () => {
    const root = await makeProject({
      "package.json": JSON.stringify({
        dependencies: { inside: "^1.0.0", outside: "^2.0.0", tagged: "latest" },
        devDependencies: { prerelease: "^1.0.0", absent: "^1.0.0" },
      }),
      "node_modules/inside/package.json": installed("inside", "1.4.0"),
      "node_modules/outside/package.json": installed("outside", "1.4.0"),
      "node_modules/tagged/package.json": installed("tagged", "0.1.0"),
      "node_modules/prerelease/package.json": installed(
        "prerelease",
        "1.1.0-alpha.1"
      ),
      "node_modules/undeclared/package.json": installed("undeclared", "9.0.0"),
    });

    await expect(
      findMissingPackages(root, [
        "inside",
        "outside",
        "tagged",
        "prerelease",
        "absent",
        "undeclared",
      ])
    ).resolves.toStrictEqual(["outside", "absent"]);
  });

  it("refuses an invalid package.json", async () => {
    const root = await makeProject({ "package.json": "{" });

    await expect(findMissingPackages(root, ["zod"])).rejects.toMatchObject({
      code: "invalid-project-file",
      details: { path: "package.json" },
    });
  });
});
