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

import { readFile, realpath, symlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  findInstalledPackage,
  findMissingPackages,
  getPackageManager,
} from "@adobe/aio-cli-lib-commerce/project";
import { createCommandRunner } from "@adobe/aio-cli-lib-commerce/testing";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { Install } from "#test/fixtures/commands/install";
import { makeProject } from "#test/utils/project";

const runCommand = createCommandRunner({
  root: new URL("../../..", import.meta.url),
});

/** The fake npm, npx, pnpm, yarn and bun, which record how they were run. */
const FAKE_BIN = fileURLToPath(
  new URL("../../fixtures/project/bin", import.meta.url)
);

/** A package.json of an installed package. */
const installed = (name: string, version: string) =>
  JSON.stringify({ name, version });

describe(getPackageManager, () => {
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
    [
      "pnpm-lock.yaml",
      "pnpm",
      { "pnpm-lock.yaml": "" },
      {
        install: ["pnpm", "i"],
        add: ["pnpm", "add", "zod@^3"],
        run: ["pnpm", "run", "build", "--watch"],
        exec: ["pnpm", "exec", "tsc", "--noEmit"],
        execRemote: ["pnpm", "dlx", "create-app@^2", "--yes"],
      },
    ],
    [
      "package-lock.json",
      "npm",
      { "package-lock.json": "" },
      {
        install: ["npm", "i"],
        add: ["npm", "i", "zod@^3"],
        run: ["npm", "run", "build", "--", "--watch"],
        exec: ["npx", "tsc", "--noEmit"],
        execRemote: ["npx", "create-app@^2", "--yes"],
      },
    ],
    [
      "yarn.lock",
      "yarn",
      { "yarn.lock": "" },
      {
        install: ["yarn", "install"],
        add: ["yarn", "add", "zod@^3"],
        run: ["yarn", "run", "build", "--watch"],
        exec: ["yarn", "exec", "tsc", "--", "--noEmit"],
        execRemote: ["npx", "create-app@^2", "--yes"],
      },
    ],
    [
      "yarn.lock and yarn 4",
      "yarn",
      {
        "yarn.lock": "",
        "package.json": JSON.stringify({ packageManager: "yarn@4.5.0" }),
      },
      {
        install: ["yarn", "install"],
        add: ["yarn", "add", "zod@^3"],
        run: ["yarn", "run", "build", "--watch"],
        exec: ["yarn", "exec", "tsc", "--noEmit"],
        execRemote: ["yarn", "dlx", "create-app@^2", "--yes"],
      },
    ],
    [
      "bun.lock",
      "bun",
      { "bun.lock": "" },
      {
        install: ["bun", "install"],
        add: ["bun", "add", "zod@^3"],
        run: ["bun", "run", "build", "--watch"],
        exec: ["bun", "x", "tsc", "--noEmit"],
        execRemote: ["bun", "x", "create-app@^2", "--yes"],
      },
    ],
  ])(
    "with %s, prints the commands of %s and runs them in the project without aio's log variables",
    async (_case, name, files, commands) => {
      const root = await makeProject(files);

      const manager = await getPackageManager(root);

      const recorded = ([bin, ...args]: string[]) =>
        [bin, root, "AIO_LOG_LEVEL=unset DEBUG=unset", ...args, ""].join("\n");

      expect(manager.name).toBe(name);

      expect({
        install: manager.command("install", []),
        add: manager.command("add", ["zod@^3"]),
        run: manager.command("run", ["build", "--watch"]),
        exec: manager.command("exec", ["tsc", "--noEmit"]),
        execRemote: manager.command("execRemote", ["create-app@^2", "--yes"]),
      }).toStrictEqual(commands);

      await manager.install();
      await manager.add(["zod@^3"]);
      await manager.exec("tsc", ["--noEmit"]);
      await manager.execRemote("create-app@^2", ["--yes"]);

      await expect(readFile(record, "utf-8")).resolves.toBe(
        [commands.install, commands.add, commands.exec, commands.execRemote]
          .map(recorded)
          .join("")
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

      await expect(getPackageManager(root)).resolves.toMatchObject({ name });
    }
  );

  it("doesn't look for a lock file above stopAt", async () => {
    const root = await makeProject({
      "pnpm-lock.yaml": "",
      "app/package.json": "{}",
    });

    const app = path.join(root, "app");

    await expect(getPackageManager(app)).resolves.toMatchObject({
      name: "pnpm",
    });

    await expect(
      getPackageManager(app, { stopAt: app })
    ).resolves.toMatchObject({ name: "npm" });
  });

  it("takes the package manager the caller names over the project's lock file", async () => {
    const root = await makeProject({ "pnpm-lock.yaml": "" });

    const manager = await getPackageManager(root, { packageManager: "bun" });

    expect({
      name: manager.name,
      install: manager.command("install", []),
    }).toStrictEqual({ name: "bun", install: ["bun", "install"] });
  });

  it("reads the installed package manager's version without its line ending", async () => {
    vi.stubEnv("PM_VERSION", "9.15.0");

    const root = await makeProject({ "pnpm-lock.yaml": "" });

    const manager = await getPackageManager(root);

    await expect(manager.version()).resolves.toBe("9.15.0");
  });

  it("has no version for a package manager that isn't installed", async () => {
    const root = await makeProject();

    vi.stubEnv("PATH", root);

    const manager = await getPackageManager(root, { packageManager: "bun" });

    await expect(manager.version()).resolves.toBeUndefined();
  });

  it("refuses a package manager it doesn't support", async () => {
    const root = await makeProject({ "deno.lock": "" });

    await expect(getPackageManager(root)).rejects.toMatchObject({
      code: "unsupported-package-manager",
      details: { packageManager: "deno" },
    });
  });

  it("reports a failed command with its code, the command and its exit code", async () => {
    vi.stubEnv("PM_EXIT", "3");

    const root = await makeProject({ "pnpm-lock.yaml": "" });

    const manager = await getPackageManager(root);

    await expect(manager.add(["zod@^3"])).rejects.toMatchObject({
      code: "install-failed",
      details: { command: "pnpm", args: ["add", "zod@^3"], exitCode: 3 },
      next: [{ command: ["pnpm", "add", "zod@^3"] }],
    });

    await expect(
      manager.execRemote("create-app@^2", ["--yes"])
    ).rejects.toMatchObject({
      code: "command-failed",
      details: {
        command: "pnpm",
        args: ["dlx", "create-app@^2", "--yes"],
        exitCode: 3,
      },
      next: [{ command: ["pnpm", "dlx", "create-app@^2", "--yes"] }],
    });
  });
});

describe("a package manager run under a spinner", () => {
  beforeEach(async () => {
    vi.stubEnv("PATH", `${FAKE_BIN}${path.delimiter}${process.env.PATH ?? ""}`);

    vi.stubEnv("PM_RECORD", path.join(await makeProject(), "record.txt"));

    vi.stubEnv("PM_SAY", "fake-pm");

    vi.stubEnv("CI", undefined);

    vi.stubEnv("DEBUG", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("prints the package manager's output on stderr when it fails, and exits 1", async () => {
    vi.stubEnv("PM_EXIT", "3");

    const root = await makeProject({ "pnpm-lock.yaml": "" });

    const run = await runCommand(Install, [`--root=${root}`], {
      terminal: true,
    });

    expect(run.exitCode).toBe(1);

    expect(run.stderr).toContain("fake-pm out");

    expect(run.stderr).toContain("fake-pm err");
  });

  it("prints none of the package manager's output when it succeeds", async () => {
    const root = await makeProject({ "pnpm-lock.yaml": "" });

    const run = await runCommand(Install, [`--root=${root}`], {
      terminal: true,
    });

    expect(run.exitCode).toBe(0);

    expect(run.stderr).not.toContain("fake-pm");
  });
});

describe(findInstalledPackage, () => {
  it("resolves a package from the folder and the folders above it, whatever its exports list, at its real path", async () => {
    const root = await makeProject({
      "node_modules/zod/package.json": installed("zod", "3.2.1"),
      "node_modules/.pnpm/linked@2.0.0/node_modules/linked/package.json":
        installed("linked", "2.0.0"),
      "node_modules/@scope/bases/package.json": JSON.stringify({
        name: "@scope/bases",
        version: "1.0.0",
        exports: { "./node.json": "./node.json" },
      }),
      "src/index.ts": "",
    });

    // pnpm's layout: node_modules/linked links to the store folder that holds its dependencies.
    await symlink(
      path.join(root, "node_modules/.pnpm/linked@2.0.0/node_modules/linked"),
      path.join(root, "node_modules/linked")
    );

    const realRoot = await realpath(root);

    expect(findInstalledPackage(path.join(root, "src"), "zod")).toStrictEqual({
      version: "3.2.1",
      packageJsonPath: path.join(realRoot, "node_modules/zod/package.json"),
    });

    expect(findInstalledPackage(root, "linked")).toStrictEqual({
      version: "2.0.0",
      packageJsonPath: path.join(
        realRoot,
        "node_modules/.pnpm/linked@2.0.0/node_modules/linked/package.json"
      ),
    });

    expect(findInstalledPackage(root, "@scope/bases")).toMatchObject({
      version: "1.0.0",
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
