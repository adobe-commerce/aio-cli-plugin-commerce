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

import type { CommandStreams, OutputStream } from "#output/streams";

const PACKAGE_ROOT = fileURLToPath(new URL("../..", import.meta.url));

/** A stream that keeps what is written to it, as a terminal or not. */
export const collect = (isTTY = false) => {
  const chunks: string[] = [];

  const stream: OutputStream = Object.assign(
    new Writable({
      decodeStrings: false,
      write(chunk: string | Uint8Array, _encoding, done) {
        chunks.push(chunk.toString());

        done();
      },
    }),
    { isTTY, columns: 80 }
  );

  return { read: () => stripVTControlCharacters(chunks.join("")), stream };
};

type CommandClass = new (
  argv: string[],
  config: Config,
  streams: CommandStreams
) => Command;

/**
 * Runs a command in this process as oclif does, with its output captured.
 *
 * @param command - The command class.
 * @param argv - Its arguments.
 */
export const runCommand = async (
  command: CommandClass,
  argv: string[] = []
) => {
  const stdout = collect();
  const stderr = collect();

  const config = await Config.load(PACKAGE_ROOT);

  const instance = new command(argv, config, {
    stdin: new PassThrough(),
    stdout: stdout.stream,
    stderr: stderr.stream,
  });

  let exitCode = 0;
  let launcherPrints = false;
  let result: unknown;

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
    result,
    stdout: stdout.read(),
    stderr: stderr.read(),
  };
};
