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

import { isCancel } from "@clack/prompts";

import { CommandError } from "#errors";

import type { Readable, Writable } from "node:stream";
import type { NextCommand } from "#errors";
import type { CommandStreams } from "#output/print";

/** Where a command asks for input. */
interface InputSetup {
  streams: CommandStreams;
  /** Whether a prompt can run. */
  interactive: boolean;
  /** The words of the command as the user ran it, such as `["aio", "commerce", "thing", "sync"]`. */
  command: readonly string[];
  /** The names of the command's positionals. Every other input is a flag. */
  positionals: readonly string[];
  /** Runs when a prompt ends, answered or interrupted. */
  prompted: () => void;
}

/** Whether a clack prompt answered, rather than returned the symbol of Ctrl-C. */
const isAnswer = <T>(answer: T): answer is Exclude<T, symbol> =>
  !isCancel(answer);

/**
 * Creates the input of a command: prompts that read stdin and draw on stderr, and the error a
 * command fails with when it can't prompt for what is missing.
 *
 * @param setup - The streams, whether a prompt can run, the command's words and its positionals,
 * and what runs when a prompt ends.
 */
export const createInput = ({
  streams,
  interactive,
  command,
  positionals,
  prompted,
}: InputSetup) => {
  const named = (input: string) =>
    positionals.includes(input) ? `<${input}>` : `--${input}`;

  /**
   * Fails with one error that names every invalid value and, when the command can't prompt, every
   * missing input. Call it before the first prompt, so a run learns all of them at once.
   *
   * @param inputs - The value of each input by its name, `undefined` when missing. A flag's name has
   * no dashes.
   * @param invalid - Each value the command can't use, with the name of its input and the values
   * allowed instead where they are a list.
   * @param next - Commands that help the user give valid values, such as one that lists them. They
   * follow the rerun with the missing inputs.
   *
   * @throws {CommandError} `invalid-input`, exit 2, when a value is invalid.
   * @throws {CommandError} `missing-input`, exit 2, when a value is missing and no prompt can run.
   */
  const require = (
    inputs: Readonly<Record<string, string | readonly string[] | undefined>>,
    invalid: readonly {
      input: string;
      value: string;
      allowed?: readonly string[];
    }[] = [],
    next: readonly NextCommand[] = []
  ) => {
    const missing = interactive
      ? []
      : Object.keys(inputs).filter((input) => inputs[input] === undefined);

    if (missing.length === 0 && invalid.length === 0) {
      return;
    }

    const invalidNames = [...new Set(invalid.map(({ input }) => input))];

    const message = [
      ...(missing.length > 0
        ? [`Missing ${missing.map(named).join(", ")}.`]
        : []),
      ...(invalid.length > 0
        ? [`Invalid ${invalidNames.map(named).join(", ")}.`]
        : []),
    ].join(" ");

    throw new CommandError({
      code: invalid.length > 0 ? "invalid-input" : "missing-input",
      exit: "usage",
      message,
      rows: invalid.map(({ input, value, allowed }) => [
        named(input),
        allowed === undefined
          ? `${value} is not valid.`
          : `${value} is not one of ${allowed.join(", ")}.`,
      ]),
      hint:
        missing.length > 0
          ? "There is no terminal to ask in, so add them to the command."
          : undefined,
      // A rerun with the missing inputs would still carry the invalid values.
      next: [
        ...(invalid.length > 0
          ? []
          : [
              {
                label: "Run it with them",
                command: [
                  ...command,
                  ...missing.flatMap((input) =>
                    positionals.includes(input)
                      ? [`<${input}>`]
                      : [`--${input}`, `<${input}>`]
                  ),
                ],
              },
            ]),
        ...next,
      ],
      details: { missing, invalid },
    });
  };

  return {
    /** Whether a prompt can run: stdin and stderr are terminals, `--json` is off and `CI` is unset. */
    interactive,
    /** The words of the command as the user ran it, without `--json`, for a next step that runs it again. */
    command,
    require,
    /**
     * Asks for a missing input. It checks that a prompt can run before `prompt` starts, so slow
     * work inside `prompt`, such as listing the choices, never runs where it can't ask.
     *
     * @param input - The name of the flag or positional that gives the input without a prompt. A
     * flag's name has no dashes.
     * @param prompt - Runs a clack prompt on the streams it gets.
     *
     * @throws {CommandError} `missing-input`, exit 2, when no prompt can run.
     * @throws {CommandError} `cancelled`, exit 130, when the person interrupts the prompt.
     */
    ask: async <T>(
      input: string,
      prompt: (io: { input: Readable; output: Writable }) => Promise<T | symbol>
    ) => {
      require({ [input]: undefined });

      const answer = await prompt({
        input: streams.stdin,
        output: streams.stderr,
      });

      prompted();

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
