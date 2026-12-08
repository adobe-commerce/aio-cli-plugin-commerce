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

import { spinner as clackSpinner } from "@clack/prompts";

import { EXIT_CODES } from "#errors";

import type { OutputStream } from "#output/print";

// clack's spinner reads keys in raw mode and ends the process with exit 0 on Ctrl-C. This runs
// on that exit and makes it 130.
const interrupted = () => {
  process.exitCode = EXIT_CODES.interrupted;
};

/**
 * Creates the spinner of a command's output. It shows on stderr while slow work runs, such as
 * calls to a service before a report, and clears when the work ends. It shows only where a
 * prompt could run: not under `--json`, in a pipe or in CI. Print nothing else while it spins.
 *
 * @param stderr - The stream it draws on.
 * @param interactive - Whether a prompt can run.
 * @param separate - Writes a blank line when a prompt ended since the last output.
 */
export const createSpinner =
  (stderr: OutputStream, interactive: boolean, separate: () => boolean) =>
  async <T>(
    message: string,
    task: (phase: (message: string) => void) => Promise<T>
  ) => {
    if (!interactive) {
      return await task(() => {
        // Nothing shows the phase.
      });
    }

    separate();

    const spin = clackSpinner({ output: stderr, withGuide: false });

    process.once("exit", interrupted);

    spin.start(message);

    try {
      return await task((next) => {
        spin.message(next);
      });
    } finally {
      spin.clear();

      process.removeListener("exit", interrupted);
    }
  };
