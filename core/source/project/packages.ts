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

import { spawn } from "node:child_process";
import { once } from "node:events";

import { getPackageInfoSync } from "local-pkg";
import { detect, getUserAgent, resolveCommand } from "package-manager-detector";
import type { Agent } from "package-manager-detector";
import { satisfies, validRange } from "semver";

import { CommandError } from "#errors";
import { ProjectDraft } from "#project/draft";

const SUPPORTED_MANAGERS = ["npm", "pnpm", "yarn", "bun"] as const;

// local-pkg's declaration types the path as any. It is a string, as its PackageInfo type says.
const readPackageInfo: (
  name: string,
  options: { paths: string[] }
) => { version?: string; packageJsonPath: string } | undefined =
  getPackageInfoSync;

/** The file descriptor of this process's stderr. */
const STDERR = 2;

/**
 * Runs a package manager command in `root`, with its output on this process's stderr, so stdout
 * keeps only the command's result.
 *
 * @throws {CommandError} `install-failed` if it can't start or exits with a failure.
 */
const run = async (
  root: string,
  { command, args }: { command: string; args: string[] }
) => {
  // aio's libraries log tokens at these levels.
  const {
    AIO_LOG_LEVEL: _level,
    DEBUG: _debug,
    ...childEnvironment
  } = process.env;

  const child = spawn(command, args, {
    cwd: root,
    env: childEnvironment,
    // Windows runs package managers through `.cmd` shims, which need a shell.
    shell: process.platform === "win32",
    stdio: ["ignore", STDERR, STDERR],
  });

  // once() rejects when the command can't start.
  const exitCode = await once(child, "close")
    .then(() => child.exitCode)
    .catch(() => null);

  if (exitCode !== 0) {
    throw new CommandError({
      code: "install-failed",
      message: `${[command, ...args].join(" ")} failed in ${root}.`,
      next: [{ label: "See why", command: [command, ...args] }],
      details: { command, args, exitCode },
    });
  }
};

/**
 * The package manager of the project at `root`, from its lock file or the `packageManager` and
 * `devEngines` fields, looked up from `root` to `stopAt`. Without them it is the package manager
 * that runs this process, else npm.
 *
 * @param root - The project's folder, where the returned commands run.
 * @param options - `stopAt`, the last folder to look in.
 *
 * @throws {CommandError} `unsupported-package-manager` if it is not npm, pnpm, yarn or bun.
 */
export const detectPackageManager = async (
  root: string,
  options: { stopAt?: string } = {}
) => {
  const detected = await detect({ cwd: root, stopDir: options.stopAt });

  const agent: Agent = detected?.agent ?? getUserAgent() ?? "npm";

  const name = SUPPORTED_MANAGERS.find(
    (manager) => manager === agent.split("@")[0]
  );

  if (name === undefined) {
    throw new CommandError({
      code: "unsupported-package-manager",
      message: `${agent} is not a supported package manager.`,
      hint: "Use npm, pnpm, yarn or bun.",
      details: { packageManager: agent },
    });
  }

  const resolve = (command: "add" | "install", args: string[]) =>
    resolveCommand(agent, command, args) ?? {
      command: "npm",
      args: ["install", ...args],
    };

  return {
    name,
    /**
     * The command line that runs a package.json script, for a script that runs another.
     *
     * @param script - The script's name.
     */
    runScriptCommand: (script: string) => `${name} run ${script}`,
    /**
     * Adds packages to the project, as `pnpm add` or `npm install` does.
     *
     * @param specs - The packages, such as `typescript@^5`.
     *
     * @throws {CommandError} `install-failed` if the package manager fails.
     */
    add: async (specs: string[]) => {
      await run(root, resolve("add", specs));
    },
    /**
     * Installs what package.json declares.
     *
     * @throws {CommandError} `install-failed` if the package manager fails.
     */
    install: async () => {
      await run(root, resolve("install", []));
    },
  };
};

/** The package manager of a project, as {@link detectPackageManager} returns it. */
export type PackageManager = Awaited<ReturnType<typeof detectPackageManager>>;

/**
 * The installed version of a package that `from` resolves, as Node resolves a bare name: from
 * `node_modules` in `from` and each folder above it.
 *
 * @param from - The folder to resolve from.
 * @param name - The package's name.
 *
 * @returns Its version and the path of its package.json, or `undefined` when it isn't installed
 * or has no version.
 */
export const findInstalledPackage = (from: string, name: string) => {
  const info = readPackageInfo(name, { paths: [from] });

  return info?.version === undefined
    ? undefined
    : { version: info.version, packageJsonPath: info.packageJsonPath };
};

/**
 * The packages that `root` doesn't resolve at the range its package.json declares in
 * `dependencies` or `devDependencies`, prereleases included. A dist-tag, or a name package.json
 * doesn't declare, accepts any installed version. It reads from disk.
 *
 * @param root - The project's folder.
 * @param names - The packages the project needs.
 *
 * @throws {CommandError} `invalid-project-file` if package.json is invalid.
 */
export const findMissingPackages = async (root: string, names: string[]) => {
  const pkg = await new ProjectDraft(root).readPackageJson();

  const declared = { ...pkg?.devDependencies, ...pkg?.dependencies };

  return names.filter((name) => {
    const installed = findInstalledPackage(root, name);
    const range = validRange(declared[name] ?? "*");

    return (
      installed === undefined ||
      (range !== null &&
        !satisfies(installed.version, range, { includePrerelease: true }))
    );
  });
};
