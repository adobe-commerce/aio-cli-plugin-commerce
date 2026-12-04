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

import type { Readable, Writable } from "node:stream";

import type { Log } from "#output/log";

/** A stream a command writes to. A terminal sets `isTTY` and `columns`. */
export type OutputStream = Writable & { columns?: number; isTTY?: boolean };

/** The stream prompts read from. A terminal sets `isTTY`. */
export type InputStream = Readable & { isTTY?: boolean };

/** The streams of a command: the process's, unless a test passes its own. */
export interface CommandStreams {
  stdin: InputStream;
  stdout: OutputStream;
  stderr: OutputStream;
}

/**
 * Everything a command writes goes through its output: messages, prompts and the `--json` document
 * on stdout; errors, how the command stopped and diagnostics on stderr.
 */
export type Output = CommandStreams & {
  /** Messages for people, on stdout. Silent under `--json`. */
  log: Log;
  /** Messages about how the command ended, such as its error, on stderr. */
  stderrLog: Log;
};

/**
 * Whether someone watches the output: stdout is a terminal and `CI` is unset.
 *
 * @param output - The command's output.
 */
export const isLiveTerminal = (output: Output) =>
  output.stdout.isTTY === true && (process.env.CI ?? "") === "";
