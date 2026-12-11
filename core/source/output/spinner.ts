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

import { clearScreenDown, moveCursor } from "node:readline";

import { spinner as clackSpinner } from "@clack/prompts";

import { EXIT_CODES } from "#errors";

import type { OutputStream } from "#output/print";

// clack's spinner reads keys in raw mode and ends the process with exit 0 on Ctrl-C. This runs
// on that exit and makes it 130.
const interrupted = () => {
  process.exitCode = EXIT_CODES.interrupted;
};

// Runs the work under clack's spinner, then clears it with the `above` lines written over it.
const spin = async <T>(
  stderr: OutputStream,
  message: string,
  task: (phase: (message: string) => void) => Promise<T>,
  above: number
) => {
  const spinner = clackSpinner({ output: stderr, withGuide: false });

  process.once("exit", interrupted);

  spinner.start(message);

  try {
    return await task((next) => {
      spinner.message(next);
    });
  } finally {
    spinner.clear();

    moveCursor(stderr, 0, -above);

    clearScreenDown(stderr);

    process.removeListener("exit", interrupted);
  }
};

/**
 * Creates the spinner of a command's output. It shows on stderr while slow work runs, such as
 * calls to a service before a report, and clears when the work ends. It shows only where a
 * prompt could run: not under `--json`, in a pipe or in CI. Print nothing else while it spins.
 * The line above it goes with it, so the block after it gets its own. With diagnostics, each
 * phase prints once as a line instead.
 *
 * @param stderr - The stream it draws on.
 * @param options - `interactive`, whether a prompt can run, `verbose`, whether diagnostics print,
 * `separate`, which writes the line above the spinner and says how many lines it wrote, and
 * `done`, which runs when the work ends.
 */
export const createSpinner =
  (
    stderr: OutputStream,
    {
      interactive,
      verbose,
      separate,
      done,
    }: {
      interactive: boolean;
      verbose: boolean;
      separate: () => number;
      done: () => void;
    }
  ) =>
  async <T>(
    message: string,
    task: (phase: (message: string) => void) => Promise<T>
  ) => {
    if (!interactive) {
      return await task(() => {
        // Nothing shows the phase.
      });
    }

    const above = separate();

    try {
      // Diagnostics lines would interleave with the spinner's frames.
      if (verbose) {
        const say = (line: string) => {
          stderr.write(`${line}\n`);
        };

        say(message);

        return await task(say);
      }

      return await spin(stderr, message, task, above);
    } finally {
      done();
    }
  };
