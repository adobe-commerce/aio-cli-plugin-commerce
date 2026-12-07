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
import { stripVTControlCharacters } from "node:util";

import { log as clackLog, spinner as clackSpinner } from "@clack/prompts";
import type { LogMessageOptions } from "@clack/prompts";
import * as v from "valibot";

import { CommandError, EXIT_CODES } from "#lib/errors";
import type { Row } from "#lib/errors";
import { cleanText, formatText, widthOf } from "#lib/style";
import type { Paint } from "#lib/style";

/** A stream a command writes to. A terminal sets `isTTY` and `columns`. */
export type OutputStream = Writable & { columns?: number; isTTY?: boolean };

/** The streams of a command: the process's, unless a test passes its own. */
export interface CommandStreams {
  stdin: Readable & { isTTY?: boolean };
  stdout: OutputStream;
  stderr: OutputStream;
}

/** One check of a diagnosis, as `doctor` commands report it. */
export interface Check {
  name: string;
  status: "passed" | "failed" | "skipped" | "warning";
  /** What the check found. */
  message?: string;
  /** What to do when it did not pass. */
  remediation?: string;
}

// The columns of clack's symbol or guide and the two spaces before each line.
const RAIL_WIDTH = 3;

const LABEL_WIDTH = 16;

const STATUS_TOKENS = {
  passed: "success",
  failed: "error",
  skipped: "muted",
  warning: "warning",
} as const;

/** Where a command writes and how it writes there. */
interface OutputSetup {
  streams: CommandStreams;
  /** Whether the command runs with `--json`. */
  json: boolean;
  paint: { stdout: Paint; stderr: Paint };
  /** The words of the command as the user ran it, such as `["aio", "commerce", "instance", "get"]`. */
  command: readonly string[];
}

/**
 * Formats rows as labels in a column of 16 and their values. A value on several lines continues
 * under the first. Values are text a command did not write, so they are cleaned and never styled.
 *
 * @param rows - The rows, in order.
 * @param paint - The painter of the stream the rows go to.
 */
export const formatRows = (rows: readonly Row[], paint: Paint) =>
  rows
    .map(([label, value]) => {
      const [first = "", ...rest] = cleanText(value).split("\n");
      const indent = " ".repeat(LABEL_WIDTH);

      return [
        `${paint("muted", `${label} `.padEnd(LABEL_WIDTH))}${first}`,
        ...rest.map((line) => `${indent}${line}`),
      ].join("\n");
    })
    .join("\n");

const visibleWidth = (text: string) => stripVTControlCharacters(text).length;

// clack's spinner reads keys in raw mode and ends the process with exit 0 on Ctrl-C. This runs
// on that exit and makes it 130.
const interrupted = () => {
  process.exitCode = EXIT_CODES.interrupted;
};

/** Whether a clack prompt answered, rather than returned the symbol of Ctrl-C. */
const isAnswer = <T>(answer: T): answer is Exclude<T, symbol> =>
  !v.is(v.symbol(), answer);

/**
 * Creates the output of a command: messages and prompts on stderr, results on stdout. Under
 * `--json` everything but errors stays silent, since stdout holds only the JSON document.
 *
 * @param setup - The streams, the `--json` state, the painters and the command's words.
 */
export const createOutput = ({
  streams,
  json,
  paint,
  command,
}: OutputSetup) => {
  const { stdin, stdout, stderr } = streams;

  const interactive =
    !json &&
    stdin.isTTY === true &&
    stderr.isTTY === true &&
    (process.env.CI ?? "") === "";

  const level = (
    print: (message: string, options: LogMessageOptions) => void
  ) => {
    const write = (message: string, spacing?: number) => {
      if (!json) {
        print(formatText(message, paint.stderr, widthOf(stderr) - RAIL_WIDTH), {
          output: stderr,
          spacing,
        });
      }
    };

    return Object.assign(
      (message: string) => {
        write(message);
      },
      {
        tight: (message: string) => {
          write(message, 0);
        },
      }
    );
  };

  const print = (text: string) => {
    if (!json) {
      stdout.write(`${text}\n`);
    }
  };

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
    /** Messages for people on stderr, with clack's symbols and guide line. Silent under `--json`. */
    log: {
      error: level(clackLog.error),
      info: level(clackLog.info),
      message: level(clackLog.message),
      step: level(clackLog.step),
      success: level(clackLog.success),
      warn: level(clackLog.warn),
    },
    /** Whether a prompt can run: stdin and stderr are terminals, `--json` is off and `CI` is unset. */
    interactive,
    /**
     * Prints text as the command's result on stdout, as it is.
     *
     * @param text - The text. A trailing newline is added.
     */
    print,
    /**
     * Prints rows of data as the command's result on stdout. On a terminal: a header, columns
     * padded with two spaces, lines cut at the terminal's width. Elsewhere: no header, one line per
     * row with its cells separated by tabs, for `cut` and `awk`.
     *
     * @param columns - The header of each column.
     * @param rows - The cells of each row, in column order.
     */
    table: (
      columns: readonly string[],
      rows: readonly (readonly string[])[]
    ) => {
      const cells = rows.map((row) =>
        row.map((cell) => cleanText(cell).replaceAll(/\s+/gu, " "))
      );

      if (stdout.isTTY !== true) {
        for (const row of cells) {
          print(row.join("\t"));
        }

        return;
      }

      const widths = columns.map((column, index) =>
        Math.max(
          visibleWidth(column),
          ...cells.map((row) => visibleWidth(row[index] ?? ""))
        )
      );

      const line = (row: readonly string[]) =>
        row
          .map((cell, index) =>
            index === row.length - 1 ? cell : cell.padEnd(widths[index] ?? 0)
          )
          .join("  ")
          .slice(0, widthOf(stdout));

      print(paint.stdout("muted", line(columns)));

      for (const row of cells) {
        print(line(row));
      }
    },
    /**
     * Prints labeled values as the command's result on stdout, one per line.
     *
     * @param rows - The labels and values.
     */
    rows: (rows: readonly Row[]) => {
      print(formatRows(rows, paint.stdout));
    },
    /**
     * Prints checks as the command's result on stdout: a status word and the check's name per
     * line, its message and remediation under it, then a line that counts each status.
     *
     * @param checks - The checks, in the order they ran.
     */
    checks: (checks: readonly Check[]) => {
      for (const check of checks) {
        const word = paint.stdout(
          STATUS_TOKENS[check.status],
          check.status.padEnd(8)
        );

        print(`${word}  ${check.name}`);

        for (const detail of [check.message, check.remediation]) {
          if (detail !== undefined) {
            print(`          ${cleanText(detail)}`);
          }
        }
      }

      const counts = (
        ["passed", "failed", "warning", "skipped"] as const
      ).flatMap((status) => {
        const count = checks.filter((check) => check.status === status).length;

        return count > 0 ? [`${count} ${status}`] : [];
      });

      print(`\n${counts.join(", ")}.`);
    },
    /**
     * Prints what a command created or changed: its rows on a terminal, the bare id elsewhere, so
     * `id=$(aio ...)` captures it.
     *
     * @param id - The id of the resource.
     * @param rows - What people read about it.
     */
    receipt: (id: string, rows: readonly Row[]) => {
      print(stdout.isTTY === true ? formatRows(rows, paint.stdout) : id);
    },
    /**
     * Prints, on stderr, which target the command acts on when the user didn't name it, such as
     * a saved default. Silent under `--json`.
     *
     * @param rows - The target and where it came from.
     */
    context: (rows: readonly Row[]) => {
      if (!json) {
        stderr.write(`${formatRows(rows, paint.stderr)}\n\n`);
      }
    },
    /**
     * Shows a spinner on stderr while slow work runs, such as calls to a service before a report,
     * and clears it when the work ends. Only where a prompt could run: not under `--json`, in a
     * pipe or in CI. Print nothing else while it spins.
     *
     * @param message - The phase, such as "Checking the association".
     * @param task - The work. It may rename the phase with the function it gets.
     */
    spinner: async <T>(
      message: string,
      task: (phase: (message: string) => void) => Promise<T>
    ) => {
      if (!interactive) {
        return await task(() => {
          // Nothing shows the phase.
        });
      }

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
    },
    /**
     * Fails with `missing-input` that names every flag whose value is missing, when the command
     * can't prompt for them. Call it before the first prompt, so a run without a terminal learns
     * all of them at once.
     *
     * @param inputs - Each flag, without its dashes, and its value, `undefined` when missing.
     *
     * @throws {CommandError} `missing-input`, exit 2, when a value is missing and no prompt can run.
     */
    requireInputs: (inputs: Readonly<Record<string, string | undefined>>) => {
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
     */
    ask: async <T>(
      flag: string,
      prompt: (io: { input: Readable; output: Writable }) => Promise<T | symbol>
    ) => {
      if (!interactive) {
        throw missingInput([flag]);
      }

      const answer = await prompt({ input: stdin, output: stderr });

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

/** The output of a command. Helpers outside the command class take it as a parameter. */
export type Output = ReturnType<typeof createOutput>;
