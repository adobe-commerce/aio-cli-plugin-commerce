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

import { isCancel } from "@clack/prompts";

import { CommandError } from "#errors";
import type { CommandStreams } from "#output/print";

/** Where a command asks for input. */
interface InputSetup {
  streams: CommandStreams;
  /** Whether a prompt can run. */
  interactive: boolean;
  /** The words of the command as the user ran it, such as `["aio", "commerce", "instance", "get"]`. */
  command: readonly string[];
}

/** Whether a clack prompt answered, rather than returned the symbol of Ctrl-C. */
const isAnswer = <T>(answer: T): answer is Exclude<T, symbol> =>
  !isCancel(answer);

/**
 * Creates the input of a command: prompts that read stdin and draw on stderr, and the error a
 * command fails with when it can't prompt for what is missing.
 *
 * @param setup - The streams, whether a prompt can run and the command's words.
 */
export const createInput = ({ streams, interactive, command }: InputSetup) => {
  const missingInput = (flags: string[]) =>
    new CommandError({
      code: "missing-input",
      exit: "usage",
      message: `Missing ${flags.map((flag) => `--${flag}`).join(", ")}.`,
      hint: "There is no terminal to ask in, so pass them as flags.",
      next: [
        {
          label: "Run it with them",
          command: [
            ...command,
            ...flags.flatMap((flag) => [`--${flag}`, `<${flag}>`]),
          ],
        },
      ],
      details: { missing: flags },
    });

  return {
    /** Whether a prompt can run: stdin and stderr are terminals, `--json` is off and `CI` is unset. */
    interactive,
    /**
     * Fails with `missing-input` that names every flag whose value is missing, when the command
     * can't prompt for them. Call it before the first prompt, so a run without a terminal learns
     * all of them at once.
     *
     * @param inputs - Each flag, without its dashes, and its value, `undefined` when missing.
     *
     * @throws {CommandError} `missing-input`, exit 2, when a value is missing and no prompt can run.
     */
    require: (
      inputs: Readonly<Record<string, string | readonly string[] | undefined>>
    ) => {
      const missing = Object.keys(inputs).filter(
        (flag) => inputs[flag] === undefined
      );

      if (missing.length > 0 && !interactive) {
        throw missingInput(missing);
      }
    },
    /**
     * Asks for a missing input. It checks that a prompt can run before `prompt` starts, so slow
     * work inside `prompt`, such as listing the choices, never runs where it can't ask.
     *
     * @param flag - The flag that gives the input without a prompt, without its dashes.
     * @param prompt - Runs a clack prompt on the streams it gets.
     *
     * @throws {CommandError} `missing-input`, exit 2, when no prompt can run.
     * @throws {CommandError} `cancelled`, exit 130, when the person interrupts the prompt.
     */
    ask: async <T>(
      flag: string,
      prompt: (io: { input: Readable; output: Writable }) => Promise<T | symbol>
    ) => {
      if (!interactive) {
        throw missingInput([flag]);
      }

      const answer = await prompt({
        input: streams.stdin,
        output: streams.stderr,
      });

      if (!isAnswer(answer)) {
        throw new CommandError({
          exit: "interrupted",
          code: "cancelled",
          message: "Canceled. Nothing was changed.",
        });
      }

      return answer;
    },
  };
};

/** The input of a command. Helpers outside the command class take it as a parameter. */
export type Input = ReturnType<typeof createInput>;
