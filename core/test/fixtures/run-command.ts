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

import { PassThrough, Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

import { Config, Errors } from "@oclif/core";

import type { Command } from "@oclif/core";

const PACKAGE_ROOT = fileURLToPath(new URL("../..", import.meta.url));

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

type CommandClass = new (
  argv: string[],
  config: Config,
  streams: { stdin: PassThrough; stdout: Writable; stderr: Writable }
) => Command;

/** How the command's streams look, and aio's theme. */
interface Options {
  /** stdin and stderr are terminals, as when a person runs the command. */
  terminal?: boolean;
  /** stdout is a terminal. */
  stdoutTerminal?: boolean;
  /** Keys typed into stdin, such as `"\r"` to accept a prompt's default. */
  keys?: string;
  /** The content of aio's `theme.json`. */
  theme?: Config["theme"];
}

/**
 * Runs a command in this process as oclif does, with its output captured and ANSI codes removed
 * from it, except in `rawStdout` and `rawStderr`.
 *
 * @param command - The command class.
 * @param argv - Its arguments.
 * @param options - Which streams are terminals, what is typed, and the theme.
 */
export const runCommand = async (
  command: CommandClass,
  argv: string[] = [],
  options: Options = {}
) => {
  const terminal = options.terminal ?? false;
  const stdout = collect(options.stdoutTerminal ?? false);
  const stderr = collect(terminal);

  const stdin = Object.assign(new PassThrough(), {
    isTTY: terminal,
    setRawMode: () => stdin,
  });

  const config = await Config.load(PACKAGE_ROOT);

  config.bin = "aio";
  config.theme = options.theme;

  const instance = new command(argv, config, {
    stdin,
    stdout: stdout.stream,
    stderr: stderr.stream,
  });

  let exitCode = 0;
  let launcherPrints = false;
  let result: unknown;

  if (options.keys !== undefined) {
    stdin.write(options.keys);
  }

  try {
    // `_run` runs `init`, `run`, `catch` and `finally` as oclif does. It is protected,
    // and only an index access reaches it.
    // oxlint-disable-next-line typescript/dot-notation -- see above
    result = await instance["_run"]<unknown>();
  } catch (error) {
    if (!(error instanceof Errors.ExitError)) {
      throw error;
    }

    exitCode = error.oclif.exit ?? 1;

    launcherPrints = error.skipOclifErrorHandling !== true;
  }

  return {
    exitCode,
    /** Whether aio's launcher, with its own copy of oclif, would print the exit error. */
    launcherPrints,
    /** What the command hands back to aio's launcher. */
    result,
    stdout: stripVTControlCharacters(stdout.raw()),
    stderr: stripVTControlCharacters(stderr.raw()),
    rawStdout: stdout.raw(),
    rawStderr: stderr.raw(),
  };
};
