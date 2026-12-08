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

import { Console } from "node:console";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PassThrough, Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

import { Config, Errors, Plugin } from "@oclif/core";

import type { Command, Interfaces } from "@oclif/core";
import type { CommandStreams } from "#output/print";

/**
 * A command class, built as oclif builds it with the streams core's base command writes to. Its
 * `run` is implemented, so the runner can extend it.
 */
type CommandClass = new (
  argv: string[],
  config: Config,
  streams: CommandStreams
) => Command & Pick<Command, "run">;

/** Where {@link createCommandRunner} finds the plugin, and the hooks it answers instead. */
interface RunnerOptions {
  /** The plugin's root folder, the one with its `package.json`. */
  root: string | URL;
  /** Files that answer a hook event instead of the plugin's own, relative to the root. */
  hooks?: Record<string, string>;
}

/** How the command's streams look, aio's theme, and the other plugins installed. */
interface RunOptions {
  /** stdin and stderr are terminals, as when a person runs the command. */
  terminal?: boolean;
  /** stdout is a terminal. */
  stdoutTerminal?: boolean;
  /** Keys typed into stdin, such as `"\r"` to accept a prompt's default. */
  keys?: string;
  /** The content of aio's `theme.json`. */
  theme?: Config["theme"];
  /** Other plugins oclif lists as installed, by name and version, such as `@adobe/aio-cli`. */
  plugins?: Record<string, string>;
}

/** What a command run left behind. */
interface CommandRun {
  exitCode: number;
  /** stdout without ANSI codes. */
  stdout: string;
  /** stderr without ANSI codes. */
  stderr: string;
  rawStdout: string;
  rawStderr: string;
  /** What the command hands back to aio's launcher. */
  result: unknown;
  /** Whether aio's launcher, with its own copy of oclif, would print the exit error. */
  launcherPrints: boolean;
  /** stdout parsed as JSON, when read. */
  readonly json: unknown;
}

/** A stream that keeps what is written to it, as a terminal or not. */
const collect = (isTTY: boolean) => {
  const chunks: string[] = [];

  const stream = Object.assign(
    new Writable({
      decodeStrings: false,
      write(chunk: string | Uint8Array, _encoding, done) {
        chunks.push(chunk.toString());

        done();
      },
    }),
    { isTTY, columns: 80 }
  );

  return { raw: () => chunks.join(""), stream };
};

/**
 * Makes `stream` keep each chunk written to it in `writes` instead of writing it.
 *
 * @returns A function that puts the stream's own `write` back.
 */
const recordWrites = (stream: NodeJS.WriteStream, writes: string[]) => {
  // oxlint-disable-next-line typescript/unbound-method -- it goes back on the same stream and is never called here.
  const { write } = stream;

  stream.write = (chunk: string | Uint8Array) => {
    writes.push(String(chunk));

    return true;
  };

  return () => {
    stream.write = write;
  };
};

// aio's config keeps, on these global symbols, the dot-env file it loaded last and the variables
// it added from it. Its next load deletes those variables from process.env, a test's stub of the
// same name included.
const AIO_DOTENV_STATE = [
  Symbol.for("aio-cli-config.envfile"),
  Symbol.for("aio-cli-config.envVars"),
];

/**
 * Saves what aio's config remembers of the dot-env file it loaded last.
 *
 * @returns A function that puts it back, to match the `process.env` a run started with.
 */
const saveAioDotEnvState = () => {
  const globals: { [key: symbol]: string | string[] | undefined } = globalThis;

  const saved = AIO_DOTENV_STATE.map((key) => [key, globals[key]] as const);

  return () => {
    for (const [key, value] of saved) {
      globals[key] = value;
    }
  };
};

/**
 * Loads the plugin's oclif config without its commands, so no command module is imported until a
 * test runs it.
 */
const loadConfig = async (root: string, hooks: Record<string, string>) => {
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- oclif reads package.json into this type without a check too.
  const pjson: Interfaces.PJSON = JSON.parse(
    await readFile(path.join(root, "package.json"), "utf-8")
  );

  const config = await Config.load({
    root,
    pjson: {
      ...pjson,
      oclif: {
        ...pjson.oclif,
        commands: undefined,
        hooks: { ...pjson.oclif?.hooks, ...hooks },
      },
    },
  });

  config.bin = "aio";

  return config;
};

/**
 * Creates a function that runs a plugin's commands in this process as oclif does, with their
 * output captured. It loads the plugin's oclif config once, on the first run. It imports no test
 * runner: a failed check throws an `Error`.
 *
 * @param options - The plugin's root folder, and files that answer hook events instead of the
 * plugin's own.
 * @example
 * ```ts
 * const runCommand = createCommandRunner({ root: new URL("../..", import.meta.url) });
 * const run = await runCommand(List, ["--json"]);
 * ```
 */
export const createCommandRunner = ({ root, hooks = {} }: RunnerOptions) => {
  let loading: Promise<Config> | undefined;

  /**
   * Runs a command with its own streams and returns its exit code and output, with ANSI codes
   * removed except in `rawStdout` and `rawStderr`. After the run, `process.env` is the object the
   * run started with, and aio's config remembers the dot-env variables it remembered then, so its
   * next load doesn't delete a variable a test stubs.
   *
   * @param command - The command class.
   * @param argv - Its arguments.
   * @param options - Which streams are terminals, what is typed, aio's theme, and the other
   * plugins installed for this run.
   * @throws {Error} When the command wrote to the process's streams or the console instead of its
   * own streams, listing each write.
   */
  return async (
    command: CommandClass,
    argv: string[] = [],
    options: RunOptions = {}
  ) => {
    loading ??= loadConfig(
      root instanceof URL ? fileURLToPath(root) : root,
      hooks
    );

    const config = await loading;
    const terminal = options.terminal ?? false;
    const stdout = collect(options.stdoutTerminal ?? false);
    const stderr = collect(terminal);

    const stdin = Object.assign(new PassThrough(), {
      isTTY: terminal,
      setRawMode: () => stdin,
    });

    config.theme = options.theme;

    const installed = config.plugins;
    config.plugins = new Map(installed);

    await Promise.all(
      Object.entries(options.plugins ?? {}).map(async ([name, version]) => {
        // A linked plugin keeps the root it is given, and without a manifest it has no commands.
        const plugin = new Plugin({
          root: config.root,
          type: "link",
          ignoreManifest: true,
          pjson: { name, version, oclif: {} },
        });

        await plugin.load();

        config.plugins.set(name, plugin);
      })
    );

    // `_run`, which runs `init`, `run`, `catch` and `finally` as oclif does, is protected.
    class TestCommand extends command {
      async runInTest() {
        return await this._run<unknown>();
      }
    }

    const leaks: string[] = [];
    const { env } = process;
    const restoreAioDotEnv = saveAioDotEnvState();
    const { console: testConsole } = globalThis;
    const restoreStdout = recordWrites(process.stdout, leaks);
    const restoreStderr = recordWrites(process.stderr, leaks);

    // Vitest's console doesn't write to the process's streams, so the run gets one that does.
    globalThis.console = new Console(process.stdout, process.stderr);

    let exitCode = 0;
    let launcherPrints = false;
    let result: unknown;

    if (options.keys !== undefined) {
      stdin.write(options.keys);
    }

    try {
      result = await new TestCommand(argv, config, {
        stdin,
        stdout: stdout.stream,
        stderr: stderr.stream,
      }).runInTest();
    } catch (error) {
      if (!(error instanceof Errors.ExitError)) {
        throw error;
      }

      exitCode = error.oclif.exit ?? 1;
      launcherPrints = error.skipOclifErrorHandling !== true;
    } finally {
      restoreStdout();
      restoreStderr();
      globalThis.console = testConsole;
      config.plugins = installed;
      // aio's config replaces process.env with a copy when it loads a project's dot-env file.
      process.env = env;
      restoreAioDotEnv();
    }

    if (leaks.length > 0) {
      throw new Error(
        `The command wrote to the process's streams or the console:\n${leaks.join("")}`
      );
    }

    const run: CommandRun = {
      exitCode,
      launcherPrints,
      result,
      stdout: stripVTControlCharacters(stdout.raw()),
      stderr: stripVTControlCharacters(stderr.raw()),
      rawStdout: stdout.raw(),
      rawStderr: stderr.raw(),
      get json() {
        const json: unknown = JSON.parse(this.stdout);

        return json;
      },
    };

    return run;
  };
};
