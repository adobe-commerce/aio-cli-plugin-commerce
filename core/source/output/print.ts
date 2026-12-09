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

import { log as clackLog } from "@clack/prompts";
import stringWidth from "fast-string-width";
import { wrapAnsi } from "fast-wrap-ansi";

import { formatChecks } from "#output/checks";
import {
  cleanText,
  formatCommand,
  formatRows,
  formatText,
  widthOf,
} from "#output/format";
import { createSpinner } from "#output/spinner";

import type { Readable, Writable } from "node:stream";
import type { LogMessageOptions } from "@clack/prompts";
import type { NextCommand, Row } from "#errors";
import type { Check } from "#output/checks";
import type { Paint, Token } from "#output/style";

/** A stream a command writes to. A terminal sets `isTTY` and `columns`. */
export type OutputStream = Writable & { columns?: number; isTTY?: boolean };

/** The streams of a command: the process's, unless a test passes its own. */
export interface CommandStreams {
  stdin: Readable & { isTTY?: boolean };
  stdout: OutputStream;
  stderr: OutputStream;
}

/**
 * A table cell, as plain text or as text in the color of one of core's tokens, linked to `href`
 * where the stream shows hyperlinks.
 */
export type Cell = string | { text: string; token?: Token; href?: string };

const URL_TEXT = /^[a-z][\d+.a-z-]*:\/\/\S+$/iu;

// The columns of clack's symbol or guide and the two spaces before each line.
const RAIL_WIDTH = 3;

/** What a message carries besides its text. */
interface MessageOptions {
  /**
   * Questions that name what may have caused what the message reports, when the command can only
   * guess, each on its own line under the message as an error's are.
   */
  possibleCauses?: readonly string[];
}

/** What a prompt or a follow drew on stderr, which the output after it sets itself apart from. */
export type Drawn = "prompt" | "follow";

/** Where a command writes and how it writes there. */
interface OutputSetup {
  streams: CommandStreams;
  /** Whether the command runs with `--json`. */
  json: boolean;
  /** Whether a prompt can run, which is where a spinner shows. */
  interactive: boolean;
  /** Whether diagnostics print, with `--verbose` or `DEBUG`. */
  verbose: boolean;
  /** Whether a message shows clack's guide line above it, read when it prints: true once a prompt or a follow ran. */
  rail: () => boolean;
  paint: { stdout: Paint; stderr: Paint };
  /** Says what a prompt or a follow drew on stderr since the last output, and forgets it. */
  takeDrawn: () => Drawn | undefined;
}

/**
 * Writes clack's guide line, which carries a flow's trail from a prompt to the output after it.
 *
 * @param stream - The stream the prompt drew on.
 */
const writeGuide = (stream: OutputStream) => {
  clackLog.message([], { output: stream });
};

/**
 * Creates the output of a command: messages on stderr, results on stdout. Under `--json`
 * everything but errors stays silent, since stdout holds only the JSON document.
 *
 * @param setup - The streams, the `--json` state, whether a prompt can run, whether diagnostics
 * print, the painters and whether a prompt just ended.
 */
export const createOutput = ({
  streams,
  json,
  interactive,
  verbose,
  rail,
  paint,
  takeDrawn,
}: OutputSetup) => {
  const { stdout, stderr } = streams;

  // The block stderr ended with, which decides whether the next block needs a blank line above it.
  let last: "message" | "context" | undefined;

  const level = (
    print: (message: string, options: LogMessageOptions) => void
  ) => {
    const write = (
      message: string,
      { possibleCauses = [] }: MessageOptions,
      spacing?: number
    ) => {
      if (!json) {
        const text = [message, ...possibleCauses.map(cleanText)].join("\n");
        const drawn = takeDrawn();
        const above = drawn === undefined ? (spacing ?? 1) : 1;
        const guide = rail();

        if (drawn === "follow" || (!guide && above > 0)) {
          stderr.write("\n");
        }

        print(formatText(text, paint.stderr, widthOf(stderr) - RAIL_WIDTH), {
          output: stderr,
          spacing: guide ? above : 0,
        });

        last = "message";
      }
    };

    return Object.assign(
      (message: string, options: MessageOptions = {}) => {
        write(message, options);
      },
      {
        tight: (message: string, options: MessageOptions = {}) => {
          write(message, options, 0);
        },
      }
    );
  };

  // After a prompt the trail goes on; after a follow's tree, a message or context rows, a blank line.
  const separate = () => {
    const drawn = takeDrawn();

    if (drawn === "prompt") {
      writeGuide(stderr);
    } else if (drawn === "follow" || last !== undefined) {
      stderr.write("\n");
    }

    last = undefined;
  };

  const print = (text: string, href?: string) => {
    if (!json) {
      separate();
      stdout.write(
        `${href === undefined ? text : paint.stdout.link(text, cleanText(href))}\n`
      );
    }
  };

  const log = {
    error: level(clackLog.error),
    info: level(clackLog.info),
    message: level(clackLog.message),
    step: level(clackLog.step),
    success: level(clackLog.success),
    warn: level(clackLog.warn),
  };

  return {
    /**
     * Messages for people on stderr, with clack's symbols. Once a prompt or a follow ran, a message
     * has clack's guide line above it, else a blank line. A message takes `possibleCauses`, such as
     * `log.info("Not associated.", { possibleCauses: ["Is w-1 the workspace's id?"] })`. Silent
     * under `--json`.
     */
    log,
    /**
     * Prints a step the user can take next on stderr: a blank line, then its label and its command
     * on its own line, with no guide line above them. Silent under `--json`.
     *
     * @param step - What the step does and the command's words, such as `["aio", "login"]`.
     */
    next: ({ label, command }: NextCommand) => {
      if (!json) {
        takeDrawn();
        stderr.write("\n");
        log.info.tight(
          `${label}\n\`${formatCommand(command.map(cleanText))}\``
        );
      }
    },
    /**
     * Prints text as the command's result on stdout, as it is.
     *
     * @param text - The text. A trailing newline is added.
     * @param href - The URL the text links to where stdout shows hyperlinks, such as the text itself.
     */
    print,
    /**
     * Prints rows of data as the command's result on stdout, every cell in full, and nothing when
     * there are no rows. On a terminal: a header and columns padded to the widest cell, measured in
     * terminal columns, with two spaces between them. When that is wider than the terminal, the
     * widest columns narrow, never below their header, a URL or a link, or a word up to half the
     * terminal wide, such as an id, and their cells wrap between words, or inside a longer word,
     * onto more lines of the row. When the table still doesn't fit, the terminal wraps it.
     * Elsewhere: no header, one line per row with its cells separated by tabs, for `cut` and `awk`.
     *
     * @param columns - The header of each column.
     * @param rows - The cells of each row, in column order. A cell with a token shows in its color.
     */
    table: (columns: readonly string[], rows: readonly (readonly Cell[])[]) => {
      if (rows.length === 0) {
        return;
      }

      const cells = rows.map((row) =>
        row.map((cell) => {
          const { text, token, href } =
            // oxlint-disable-next-line anti-slop/no-runtime-typeof -- It tells the two kinds of `Cell` apart, not input of an unknown shape.
            typeof cell === "string" ? { text: cell } : cell;

          return {
            text: cleanText(text).replaceAll(/\s+/gu, " "),
            token,
            href: href === undefined ? undefined : cleanText(href),
          };
        })
      );

      const painted = (text: string, token?: Token, href?: string) => {
        const colored = token === undefined ? text : paint.stdout(token, text);

        return href === undefined ? colored : paint.stdout.link(colored, href);
      };

      if (stdout.isTTY !== true) {
        for (const row of cells) {
          print(
            row
              .map(({ text, token, href }) => painted(text, token, href))
              .join("\t")
          );
        }

        return;
      }

      // A column never narrows below its header, a URL or a link, or a word up to half the terminal
      // wide; a longer word may break.
      const longest = widthOf(stdout) / 2;

      const minimums = columns.map((column, index) =>
        Math.max(
          stringWidth(column),
          ...cells.map((row) => {
            const cell = row[index];

            if (cell === undefined) {
              return 0;
            }

            if (cell.href !== undefined || URL_TEXT.test(cell.text)) {
              return stringWidth(cell.text);
            }

            const words = cell.text
              .split(" ")
              .map((word) => stringWidth(word))
              .filter((width) => width <= longest);

            return Math.max(0, ...words);
          })
        )
      );

      const widths = columns.map((column, index) =>
        Math.max(
          stringWidth(column),
          ...cells.map((row) => stringWidth(row[index]?.text ?? ""))
        )
      );

      const total = () =>
        widths.reduce((sum, width) => sum + width, 2 * (widths.length - 1));

      // Narrows the widest column that is still wider than its header until the table fits.
      while (total() > widthOf(stdout)) {
        const shrinkable = widths.map((width, index) =>
          width > (minimums[index] ?? 0) ? width : 0
        );

        const widest = Math.max(...shrinkable);

        if (widest === 0) {
          break;
        }

        widths[shrinkable.indexOf(widest)] = widest - 1;
      }

      const line = (
        row: readonly { text: string; token?: Token; href?: string }[]
      ) => {
        const wrapped = row.map(({ text }, index) =>
          wrapAnsi(text, widths[index] ?? 0, { hard: true }).split("\n")
        );

        const height = Math.max(...wrapped.map((lines) => lines.length));

        return Array.from({ length: height }, (_, at) =>
          row
            .map(({ token, href }, index) => {
              const text = wrapped[index]?.[at] ?? "";

              const padding =
                index === row.length - 1
                  ? 0
                  : (widths[index] ?? 0) - stringWidth(text);

              return `${text === "" ? "" : painted(text, token, href)}${" ".repeat(padding)}`;
            })
            .join("  ")
            .trimEnd()
        ).join("\n");
      };

      print(paint.stdout("muted", line(columns.map((text) => ({ text })))));

      for (const row of cells) {
        print(line(row));
      }
    },
    /**
     * Prints labeled values as the command's result on stdout, one per line, with a blank line
     * between groups, and nothing when there are no rows. The values of every group start in the
     * same column.
     *
     * @param groups - The labels and values, one array per group, such as
     * `output.rows(identity, urls)`.
     */
    rows: (...groups: readonly (readonly Row[])[]) => {
      const filled = groups.filter((rows) => rows.length > 0);

      if (filled.length > 0) {
        print(
          filled.map((rows) => formatRows(rows, paint.stdout)).join("\n\n")
        );
      }
    },
    /**
     * Prints checks as the command's result on stdout: per check, a status glyph, its label and
     * what it found, then the commands that help when it failed or warns, grouped under headings
     * when checks have a group, and a line that counts each status and the fixable checks.
     *
     * @param checks - The checks, in the order they ran.
     */
    checks: (checks: readonly Check[]) => {
      print(formatChecks(checks, paint.stdout, widthOf(stdout)));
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
     * a saved default: on clack's trail once a prompt or a follow ran. Silent under `--json`.
     *
     * @param rows - The target and where it came from.
     */
    context: (rows: readonly Row[]) => {
      if (json) {
        return;
      }

      if (takeDrawn() === "follow") {
        stderr.write("\n");
      }

      if (rail()) {
        clackLog.message(formatRows(rows, paint.stderr), { output: stderr });
      } else {
        stderr.write(
          `${last === "message" ? "\n" : ""}${formatRows(rows, paint.stderr)}\n`
        );
      }

      last = "context";
    },
    /**
     * Shows a spinner on stderr that names the phase of slow work, and clears it when the work
     * ends. The work gets a function that renames the phase. With diagnostics, each phase prints
     * once as a line instead.
     */
    spinner: createSpinner(stderr, { interactive, verbose, separate }),
    /**
     * Whether a process the command runs keeps its output to itself: under `--json`, where nothing
     * human prints, and while `spinner` animates, which its output would break. Pass it as the
     * package manager's `quiet`.
     */
    quiet: json || (interactive && !verbose),
  };
};

/** The output of a command. Helpers outside the command class take it as a parameter. */
export type Output = ReturnType<typeof createOutput>;
