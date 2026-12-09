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
import { readFileSync, realpathSync } from "node:fs";
import { findPackageJSON } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { detect, getUserAgent, resolveCommand } from "package-manager-detector";
import { satisfies, validRange } from "semver";
import * as v from "valibot";

import { CommandError } from "#errors";
import { formatCommand } from "#output/format";
import { ProjectDraft } from "#project/draft";

import type { Agent, ResolvedCommand } from "package-manager-detector";
import type { Diagnostics } from "#diagnostics";

/** The package managers core runs, for a flag's options or a check of a name. */
export const SUPPORTED_MANAGERS = ["npm", "pnpm", "yarn", "bun"] as const;

/** A package manager core runs: npm, pnpm, yarn or bun. */
export type PackageManagerName = (typeof SUPPORTED_MANAGERS)[number];

// The exit codes of a shell that can't find the command: sh's, and cmd's on Windows.
const NOT_FOUND_EXIT_CODES = new Set([127, 9009]);

const notFoundSchema = v.object({ code: v.literal("ENOENT") });

const installedPackageSchema = v.looseObject({
  version: v.optional(v.string()),
});

/** The file descriptor of this process's stderr. */
const STDERR = 2;

/** package-manager-detector's name for each kind of command. */
const DETECTOR_COMMANDS = {
  install: "install",
  add: "add",
  run: "run",
  exec: "execute-local",
  execRemote: "execute",
} as const;

/** How a package manager's command runs. */
interface RunOptions {
  /**
   * Keeps the command's output in memory instead of writing it to stderr, so it doesn't break a
   * spinner or print under `--json`. When the command fails, its output prints on stderr before
   * the error. Pass the output's `quiet`.
   */
  quiet?: boolean;
}

// The environment of a command core runs, without the variables at which aio's libraries log tokens.
const childEnvironment = () => {
  const { AIO_LOG_LEVEL: _level, DEBUG: _debug, ...environment } = process.env;

  return environment;
};

/**
 * Runs a command line in `root` and waits for it to exit, with its output on this process's
 * stderr, so stdout keeps only the command's result, or kept when `quiet`.
 *
 * @returns Its exit code, `null` when it couldn't start, whether it couldn't start because it isn't
 * installed, and its output when kept.
 */
const spawnIn = async (
  root: string,
  { command, args }: ResolvedCommand,
  diagnostics: Diagnostics | undefined,
  { quiet = false }: RunOptions = {}
) => {
  diagnostics?.debug("Running a command", { command, args, cwd: root });

  const started = performance.now();

  const child = spawn(command, args, {
    cwd: root,
    env: childEnvironment(),
    // Windows runs package managers through `.cmd` shims, which need a shell.
    shell: process.platform === "win32",
    stdio: quiet ? ["ignore", "pipe", "pipe"] : ["ignore", STDERR, STDERR],
  });

  const kept: Buffer[] = [];

  // Both streams are null unless the output is kept.
  for (const stream of [child.stdout, child.stderr]) {
    stream?.on("data", (chunk: Buffer) => {
      kept.push(chunk);
    });
  }

  let exitCode: number | null = null;
  let missing = false;

  // once() rejects when the command can't start, such as when it isn't installed.
  try {
    await once(child, "close");

    ({ exitCode } = child);
  } catch (error) {
    missing = v.is(notFoundSchema, error);
  }

  diagnostics?.debug("The command exited", {
    command,
    exitCode,
    missing,
    durationMs: Math.round(performance.now() - started),
  });

  return {
    exitCode,
    missing,
    output: kept.length === 0 ? undefined : Buffer.concat(kept).toString(),
  };
};

// The error of a command that exited with a failure or couldn't start.
const commandFailed = (
  root: string,
  { command, args }: ResolvedCommand,
  code: "install-failed" | "command-failed",
  { exitCode, output }: { exitCode: number | null; output?: string }
) =>
  new CommandError({
    code,
    message: `${formatCommand([command, ...args])} failed in ${root}.`,
    next: [{ label: "See why", command: [command, ...args] }],
    details: { command, args, exitCode },
    processOutput: output,
  });

/**
 * Reads `<name> --version` in `root`.
 *
 * @returns The version, or `undefined` when the package manager isn't installed.
 *
 * @throws {CommandError} `command-failed` if it runs and fails.
 */
const readVersion = async (
  root: string,
  name: PackageManagerName,
  diagnostics: Diagnostics | undefined
) => {
  const line = { command: name, args: ["--version"] };
  const ran = await spawnIn(root, line, diagnostics, { quiet: true });

  const installed =
    !ran.missing &&
    !(ran.exitCode !== null && NOT_FOUND_EXIT_CODES.has(ran.exitCode));

  if (installed && ran.exitCode !== 0) {
    throw commandFailed(root, line, "command-failed", ran);
  }

  return installed ? (ran.output ?? "").trim() : undefined;
};

/**
 * Runs a command line in `root`, with its output on this process's stderr, so stdout keeps only
 * the command's result, or kept in the error it throws when `quiet`.
 *
 * @throws {CommandError} With `code` if it can't start or exits with a failure.
 */
const run = async (
  root: string,
  line: ResolvedCommand,
  code: "install-failed" | "command-failed",
  diagnostics: Diagnostics | undefined,
  options: RunOptions = {}
) => {
  const ran = await spawnIn(root, line, diagnostics, options);

  if (ran.exitCode !== 0) {
    throw commandFailed(root, line, code, ran);
  }
};

/**
 * The package manager of the project at `root`: `packageManager` when the caller names one, else
 * the one its lock file or its `packageManager` and `devEngines` fields name, looked up from `root`
 * upwards to `stopAt`. Without them it is the package manager that runs this process, else npm.
 *
 * @param root - The project's folder, where the package manager runs.
 * @param options - `packageManager`, which skips the lookup, `stopAt`, the last folder to look in,
 * and the command's `diagnostics`, which log the package manager and each command it runs.
 *
 * @throws {CommandError} `unsupported-package-manager` if it is not npm, pnpm, yarn or bun.
 */
export const getPackageManager = async (
  root: string,
  options: {
    packageManager?: PackageManagerName;
    stopAt?: string;
    diagnostics?: Diagnostics;
  } = {}
) => {
  const { diagnostics, packageManager: given } = options;

  const detected =
    given === undefined
      ? await detect({ cwd: root, stopDir: options.stopAt })
      : null;

  const agent: Agent = given ?? detected?.agent ?? getUserAgent() ?? "npm";

  diagnostics?.debug("Picked the package manager", {
    packageManager: agent,
    root,
    given: given !== undefined,
    fromProject: detected !== null,
  });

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

  const resolve = (kind: keyof typeof DETECTOR_COMMANDS, args: string[]) => {
    const resolved = resolveCommand(agent, DETECTOR_COMMANDS[kind], args);

    // package-manager-detector has each of these commands for npm, pnpm, yarn and bun.
    if (resolved === null) {
      throw new Error(
        `package-manager-detector has no ${kind} command for ${agent}.`
      );
    }

    return resolved;
  };

  return {
    name,
    /**
     * The package manager's version, from `<name> --version`, or `undefined` when it isn't
     * installed.
     *
     * @throws {CommandError} `command-failed` if it is installed and `--version` fails.
     */
    version: async () => await readVersion(root, name, diagnostics),
    /**
     * The words of a command line, to print. The other members run the same words.
     *
     * @param kind - `install`, `add`, `run` a package.json script, `exec` an installed binary or
     * `execRemote` a package that isn't installed.
     * @param args - The arguments after the package manager's own, such as the script or the
     * binary and its arguments.
     */
    command: (kind: keyof typeof DETECTOR_COMMANDS, args: string[]) => {
      const resolved = resolve(kind, args);

      return [resolved.command, ...resolved.args];
    },
    /**
     * Installs what package.json declares.
     *
     * @param runOptions - `quiet` keeps the package manager's output unless it fails.
     *
     * @throws {CommandError} `install-failed` if the package manager fails.
     */
    install: async (runOptions?: RunOptions) => {
      await run(
        root,
        resolve("install", []),
        "install-failed",
        diagnostics,
        runOptions
      );
    },
    /**
     * Adds packages to the project, as `pnpm add` or `npm install` does.
     *
     * @param specs - The packages, such as `typescript@^5`.
     * @param runOptions - `quiet` keeps the package manager's output unless it fails.
     *
     * @throws {CommandError} `install-failed` if the package manager fails.
     */
    add: async (specs: string[], runOptions?: RunOptions) => {
      await run(
        root,
        resolve("add", specs),
        "install-failed",
        diagnostics,
        runOptions
      );
    },
    /**
     * Runs a binary installed in the project, as `pnpm exec` or `npx` does.
     *
     * @param bin - The binary's name.
     * @param args - Its arguments.
     * @param runOptions - `quiet` keeps the binary's output unless it fails.
     *
     * @throws {CommandError} `command-failed` if it fails.
     */
    exec: async (bin: string, args: string[], runOptions?: RunOptions) => {
      await run(
        root,
        resolve("exec", [bin, ...args]),
        "command-failed",
        diagnostics,
        runOptions
      );
    },
    /**
     * Runs the binary of a package that isn't installed, as `pnpm dlx` or `npx` does.
     *
     * @param spec - The package, such as `create-app@^2`.
     * @param args - The binary's arguments.
     * @param runOptions - `quiet` keeps the binary's output unless it fails.
     *
     * @throws {CommandError} `command-failed` if it fails.
     */
    execRemote: async (
      spec: string,
      args: string[],
      runOptions?: RunOptions
    ) => {
      await run(
        root,
        resolve("execRemote", [spec, ...args]),
        "command-failed",
        diagnostics,
        runOptions
      );
    },
  };
};

/** The package manager of a project, as {@link getPackageManager} returns it. */
export type PackageManager = Awaited<ReturnType<typeof getPackageManager>>;

/**
 * The installed version of a package that `from` resolves, as Node resolves a bare name: from
 * `node_modules` in `from` and each folder above it.
 *
 * @param from - The folder to resolve from.
 * @param name - The package's name.
 *
 * @returns Its version and the real path of its package.json, links resolved, or `undefined` when
 * it isn't installed or has no version.
 */
export const findInstalledPackage = (from: string, name: string) => {
  let packageJsonPath: string | undefined;

  try {
    // Node finds the package's root without its `exports`, which may leave out package.json.
    const found = findPackageJSON(
      name,
      pathToFileURL(`${path.resolve(from)}${path.sep}`)
    );

    // pnpm links packages into node_modules; a require from the package's folder must start from
    // where its own dependencies sit, as Node's resolver does.
    packageJsonPath = found === undefined ? undefined : realpathSync(found);
  } catch (error) {
    if (
      !(
        error instanceof Error &&
        "code" in error &&
        error.code === "ERR_MODULE_NOT_FOUND"
      )
    ) {
      throw error;
    }
  }

  const version =
    packageJsonPath === undefined
      ? undefined
      : v.parse(
          installedPackageSchema,
          JSON.parse(readFileSync(packageJsonPath, "utf-8"))
        ).version;

  return packageJsonPath === undefined || version === undefined
    ? undefined
    : { version, packageJsonPath };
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
