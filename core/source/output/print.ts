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

import { log as clackLog } from "@clack/prompts";
import type { LogMessageOptions } from "@clack/prompts";

import type { Row } from "#errors";
import { formatChecks } from "#output/checks";
import type { Check } from "#output/checks";
import { cleanText, formatRows, formatText, widthOf } from "#output/format";
import { createSpinner } from "#output/spinner";
import type { Paint } from "#output/style";

/** A stream a command writes to. A terminal sets `isTTY` and `columns`. */
export type OutputStream = Writable & { columns?: number; isTTY?: boolean };

/** The streams of a command: the process's, unless a test passes its own. */
export interface CommandStreams {
  stdin: Readable & { isTTY?: boolean };
  stdout: OutputStream;
  stderr: OutputStream;
}

// The columns of clack's symbol or guide and the two spaces before each line.
const RAIL_WIDTH = 3;

/** Where a command writes and how it writes there. */
interface OutputSetup {
  streams: CommandStreams;
  /** Whether the command runs with `--json`. */
  json: boolean;
  /** Whether a prompt can run, which is where a spinner shows. */
  interactive: boolean;
  paint: { stdout: Paint; stderr: Paint };
}

const visibleWidth = (text: string) => stripVTControlCharacters(text).length;

/**
 * Creates the output of a command: messages on stderr, results on stdout. Under `--json`
 * everything but errors stays silent, since stdout holds only the JSON document.
 *
 * @param setup - The streams, the `--json` state, whether a prompt can run and the painters.
 */
export const createOutput = ({
  streams,
  json,
  interactive,
  paint,
}: OutputSetup) => {
  const { stdout, stderr } = streams;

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
     * line, its message, remediation and next commands under it, then a line that counts each
     * status.
     *
     * @param checks - The checks, in the order they ran.
     */
    checks: (checks: readonly Check[]) => {
      print(formatChecks(checks, paint.stdout));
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
     * Shows a spinner on stderr that names the phase of slow work, and clears it when the work
     * ends. The work gets a function that renames the phase.
     */
    spinner: createSpinner(stderr, interactive),
  };
};

/** The output of a command. Helpers outside the command class take it as a parameter. */
export type Output = ReturnType<typeof createOutput>;
