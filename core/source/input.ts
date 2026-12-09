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

import { text } from "node:stream/consumers";

import {
  confirm as clackConfirm,
  text as clackText,
  isCancel,
  updateSettings,
} from "@clack/prompts";
import * as v from "valibot";

import { CommandError } from "#errors";
import { promptStream } from "#output/layout";

import type { Readable, Writable } from "node:stream";
import type { Interfaces } from "@oclif/core";
import type { Jsonifiable } from "type-fest";
import type { NextCommand } from "#errors";
import type { Layout } from "#output/layout";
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
  /** What the command printed so far, which decides the line above a prompt. */
  layout: Layout;
  /** Runs when a prompt ends, answered or interrupted. */
  prompted: () => void;
}

/** A destructive step the user confirms. */
export interface DestructiveStep {
  /** The verb, such as "delete". */
  action: string;
  /** What it acts on, as people know it, such as "test-instance (https://na1.api.commerce.adobe.com/x)". */
  target: string;
  /** What else happens, one sentence each. */
  effects?: readonly string[];
  /** Adds "This cannot be undone." */
  irreversible?: boolean;
  /** A name the user types to confirm, for a step too severe for a yes. */
  typeToConfirm?: string;
  /** Data for scripts in the `confirmation-required` error, such as the id of the plan to approve. */
  details?: { [key: string]: Jsonifiable | undefined };
  /**
   * Commands that go ahead without a terminal, such as one that starts a reviewed plan. They come
   * before core's `--dry-run` and `--yes`.
   */
  next?: readonly NextCommand[];
}

/** A value a command can't use. */
// oxlint-disable-next-line typescript/consistent-type-definitions -- An interface has no index signature, so the error's details would not take it as JSON.
export type InvalidValue = {
  /** The name of its flag or positional. A flag's name has no dashes. */
  input: string;
  value: string;
  /** The values allowed instead, where they are a list. */
  allowed?: readonly string[];
};

/** Ctrl-D, which a terminal in raw mode sends as this byte rather than as an end of input. */
const CTRL_D = "\u0004";

/** The one line ending {@link createInput}'s `read` drops from the end of stdin. */
const TRAILING_NEWLINE = /\r?\n$/u;

/** Whether a clack prompt answered, rather than returned the symbol of Ctrl-C. */
const isAnswer = <T>(answer: T): answer is Exclude<T, symbol> =>
  !isCancel(answer);

/**
 * Whether a prompt can run: stdin and stderr are terminals, `--json` is off and `CI` is unset.
 *
 * @param streams - The command's streams.
 * @param json - Whether `--json` is on.
 */
export const canPrompt = (streams: CommandStreams, json: boolean) =>
  !json &&
  streams.stdin.isTTY === true &&
  streams.stderr.isTTY === true &&
  (process.env.CI ?? "") === "";

/**
 * Creates the input of a command: prompts that read stdin and draw on stderr, and the error a
 * command fails with when it can't prompt for what is missing.
 *
 * @param setup - The streams, whether a prompt can run, the command's words and its positionals,
 * what the command printed so far, and what runs when a prompt ends.
 */
export const createInput = ({
  streams,
  interactive,
  command,
  positionals,
  layout,
  prompted,
}: InputSetup) => {
  // Clack ignores Ctrl-D, so a prompt would wait forever for input that has ended. It cancels the
  // prompt as Ctrl-C does instead, in every prompt drawn with core's copy of clack.
  updateSettings({ aliases: { [CTRL_D]: "cancel" } });

  const named = (input: string) =>
    positionals.includes(input) ? `<${input}>` : `--${input}`;

  const inputError = (
    missing: readonly string[],
    invalid: readonly InvalidValue[],
    next: readonly NextCommand[]
  ) => {
    const invalidNames = [...new Set(invalid.map(({ input }) => input))];

    const message = [
      ...(missing.length > 0
        ? [`Missing ${missing.map(named).join(", ")}.`]
        : []),
      ...(invalid.length > 0
        ? [`Invalid ${invalidNames.map(named).join(", ")}.`]
        : []),
    ].join(" ");

    return new CommandError({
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

  /**
   * Fails with one error that names every invalid value and, when the command can't prompt, every
   * missing input. Call it before the first prompt, so a run learns all of them at once.
   *
   * @param inputs - The value of each input by its name, `undefined` when missing. A flag's name has
   * no dashes.
   * @param invalid - Each value the command can't use.
   * @param next - Commands that help the user give valid values, such as one that lists them. They
   * follow the rerun with the missing inputs.
   *
   * @throws {CommandError} `invalid-input`, exit 2, when a value is invalid.
   * @throws {CommandError} `missing-input`, exit 2, when a value is missing and no prompt can run.
   */
  const require = (
    inputs: Readonly<Record<string, string | readonly string[] | undefined>>,
    invalid: readonly InvalidValue[] = [],
    next: readonly NextCommand[] = []
  ) => {
    const missing = interactive
      ? []
      : Object.keys(inputs).filter((input) => inputs[input] === undefined);

    if (missing.length > 0 || invalid.length > 0) {
      throw inputError(missing, invalid, next);
    }
  };

  return {
    /** Whether a prompt can run: stdin and stderr are terminals, `--json` is off and `CI` is unset. */
    interactive,
    /** The words of the command as the user ran it, without `--json`, for a next step that runs it again. */
    command,
    require,
    /**
     * The `invalid-input` error {@link require} throws for invalid values, for a command that finds
     * them only after its prompts and throws it itself.
     *
     * @param invalid - Each value the command can't use.
     * @param next - Commands that help the user give valid values, such as one that lists them.
     *
     * @example
     * throw input.invalid([{ input: "region", value: "mars", allowed: ["eu", "na"] }]);
     */
    invalid: (
      invalid: readonly InvalidValue[],
      next: readonly NextCommand[] = []
    ) => inputError([], invalid, next),
    /**
     * Asks for a missing input. It checks that a prompt can run before `prompt` starts, so slow
     * work inside `prompt`, such as listing the choices, never runs where it can't ask.
     *
     * @param input - The name of the flag or positional that gives the input without a prompt. A
     * flag's name has no dashes.
     * @param prompt - Runs a clack prompt on the streams it gets.
     *
     * @throws {CommandError} `missing-input`, exit 2, when no prompt can run.
     * @throws {CommandError} `cancelled`, exit 130, when the person interrupts the prompt with Ctrl-C
     * or Ctrl-D.
     */
    ask: async <T>(
      input: string,
      prompt: (io: { input: Readable; output: Writable }) => Promise<T | symbol>
    ) => {
      require({ [input]: undefined });

      const answer = await prompt({
        input: streams.stdin,
        output: promptStream(streams.stderr, layout),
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
    /**
     * Confirms a destructive step on the terminal, No by default; a No ends the command like
     * Ctrl-C. The command's `confirm` calls it once `-y` is ruled out.
     *
     * @param step - The step, its target and its effects, and the details and commands the refusal
     * without a terminal carries.
     * @param options - `dryRun`, whether the command has `--dry-run`, which the refusal offers.
     *
     * @throws {CommandError} `confirmation-required`, exit 2, when no prompt can run.
     * @throws {CommandError} `cancelled`, exit 130, on a No, Ctrl-C or Ctrl-D.
     */
    confirm: async (step: DestructiveStep, { dryRun }: { dryRun: boolean }) => {
      const effects = [
        ...(step.effects ?? []),
        ...(step.irreversible === true ? ["This cannot be undone."] : []),
      ];

      if (!interactive) {
        throw new CommandError({
          code: "confirmation-required",
          exit: "usage",
          message: `Confirm before you ${step.action} ${step.target}.`,
          hint: [...effects, "There is no terminal to ask in."].join(" "),
          next: [
            ...(step.next ?? []),
            ...(dryRun
              ? [
                  {
                    label: "See what it would change",
                    command: [...command, "--dry-run"],
                  },
                ]
              : []),
            { label: "Confirm it", command: [...command, "--yes"] },
          ],
          details: {
            ...step.details,
            action: step.action,
            target: step.target,
            effects: step.effects ?? [],
          },
        });
      }

      const io = {
        input: streams.stdin,
        output: promptStream(streams.stderr, layout),
      };

      const expected = step.typeToConfirm;

      const answer =
        expected === undefined
          ? await clackConfirm({
              ...io,
              message: [
                `${step.action[0]?.toUpperCase()}${step.action.slice(1)} ${step.target}?`,
                ...effects,
              ].join("\n"),
              initialValue: false,
            })
          : await clackText({
              ...io,
              message: [
                `Type ${expected} to ${step.action} ${step.target}.`,
                ...effects,
              ].join("\n"),
              validate: (value) =>
                value === expected
                  ? undefined
                  : `Type ${expected}, or press Ctrl-C.`,
            });

      prompted();

      if (isCancel(answer) || answer === false) {
        throw new CommandError({
          exit: "interrupted",
          code: "cancelled",
          message: "Canceled. Nothing was changed.",
        });
      }
    },
    /**
     * Reads stdin to its end, for an input given as `-`, without the one line ending at its end.
     *
     * @param input - The name of the flag or positional given as `-`. A flag's name has no dashes.
     *
     * @throws {CommandError} `missing-input`, exit 2, when stdin is a terminal, so nothing was piped.
     */
    read: async (input: string) => {
      if (streams.stdin.isTTY === true) {
        throw new CommandError({
          code: "missing-input",
          exit: "usage",
          message: `Missing ${named(input)}: it is -, which reads it from stdin, and stdin is a terminal.`,
          hint: "Pipe the value into the command, or give it in place of -.",
          details: { missing: [input], invalid: [] },
        });
      }

      const piped = await text(streams.stdin);

      return piped.replace(TRAILING_NEWLINE, "");
    },
  };
};

/**
 * The flags without their `options`, for oclif's parse, which matches them with case and stops at
 * the first value outside them. {@link matchOptions} checks them after the parse instead.
 *
 * @param flags - The command's flags.
 */
export const withoutOptions = (flags: Interfaces.FlagInput = {}) =>
  Object.fromEntries<Interfaces.FlagInput[string]>(
    Object.entries(flags).map(([name, flag]) => [
      name,
      flag.type === "option" ? { ...flag, options: undefined } : flag,
    ])
  );

// What `withHiddenOptions` adds to a flag.
const hiddenSchema = v.object({ hiddenOptions: v.array(v.string()) });

/**
 * Sets each value of a flag with `options` to the option it names, in any case, or to the hidden
 * option it names when the flag has them.
 *
 * @param parsed - The values oclif parsed with the flags {@link withoutOptions} returns.
 * @param flags - The command's flags.
 *
 * @returns The values, and each one that names none of its flag's options, as the user typed it,
 * with only the visible options as the allowed values.
 */
export const matchOptions = (
  parsed: Readonly<
    Record<string, string | string[] | number | boolean | undefined>
  >,
  flags: Interfaces.FlagInput = {}
) => {
  const values = { ...parsed };
  const invalid: InvalidValue[] = [];

  for (const [name, flag] of Object.entries(flags)) {
    const given = parsed[name];

    if (
      flag.type !== "option" ||
      flag.options === undefined ||
      given === undefined
    ) {
      continue;
    }

    const { options } = flag;
    const hidden = v.safeParse(hiddenSchema, flag);

    const accepted = [
      ...options,
      ...(hidden.success ? hidden.output.hiddenOptions : []),
    ];

    const matched = [given].flat().map((value) => {
      const typed = String(value);

      const option = accepted.find(
        (entry) => entry.toLowerCase() === typed.toLowerCase()
      );

      if (option === undefined) {
        invalid.push({ input: name, value: typed, allowed: options });
      }

      return option ?? typed;
    });

    values[name] = Array.isArray(given) ? matched : matched[0];
  }

  return { values, invalid };
};

/** The input of a command. Helpers outside the command class take it as a parameter. */
export type Input = ReturnType<typeof createInput>;
