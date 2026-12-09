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

import { stripVTControlCharacters } from "node:util";

import { wrapAnsi } from "fast-wrap-ansi";

import type { Row } from "#errors";
import type { Paint } from "#output/style";

const COMMAND_LINE = /^(?<indent>\s*)`(?<command>[^`]+)`\s*$/u;

const INLINE_COMMAND = /`[^`\n]+`/gu;

// Unicode noncharacters, which no real text carries, so data a command passes through, such as a
// service's response with `**` in it, is never taken for a mark.
const OPEN_MARK = "\uFDD0";
const CLOSE_MARK = "\uFDD1";

const EMPHASIS = /\uFDD0(?<text>[^\uFDD0\uFDD1]*)\uFDD1/gu;

const MARKS = /[\uFDD0\uFDD1]/gu;

// Wrapping breaks only at spaces, so a command's spaces become no-break spaces while it wraps.
/** A space that wrapping never breaks at; formatText turns it back into a space. */
export const NO_BREAK = "\u00A0";

// C0 and C1 controls other than tab and newline, and the bidi marks and overrides.
const CONTROL =
  // oxlint-disable-next-line no-control-regex -- Matching control characters is the point.
  /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu;

/**
 * Removes escape sequences, control characters and bidi marks from text a command did not write,
 * such as a name a service returned, so it can't move the cursor or reorder a line.
 *
 * @param text - The text as the service sent it.
 */
export const cleanText = (text: string) =>
  stripVTControlCharacters(text).replaceAll(CONTROL, "");

/** The width to wrap at: the stream's columns, or 80 when it has none or too few to read. */
export const widthOf = (stream: { columns?: number }) =>
  stream.columns === undefined || stream.columns < 20 ? 80 : stream.columns;

/**
 * Marks an id or a version in running text: a message, an error, a hint, a check or a line
 * `print` writes. It shows in the `emphasis` style where the stream gets colors, and plain
 * elsewhere, in tables and rows, and in every `--json` document. Prompts draw it as it is, so keep
 * it out of a prompt's text.
 *
 * @param text - The id or version, such as `1.4.0`.
 *
 * @example
 * output.log.success(`Installed ${emphasize(version)}.`);
 */
export const emphasize = (text: string) => `${OPEN_MARK}${text}${CLOSE_MARK}`;

/**
 * Removes the marks of {@link emphasize}, for text that shows plain, such as a JSON document.
 *
 * @param text - Text with the marks.
 */
export const plainText = (text: string) => text.replaceAll(MARKS, "");

/**
 * Shows the text {@link emphasize} marks in the `emphasis` style where the stream gets colors, and
 * plain where it doesn't.
 *
 * @param text - Text with the marks.
 * @param paint - The painter of the stream the text goes to.
 */
export const renderEmphasis = (text: string, paint: Paint) =>
  plainText(
    text.replaceAll(EMPHASIS, (_span, marked: string) =>
      paint("emphasis", marked)
    )
  );

/**
 * Renders core's text markup and wraps the prose. A line that holds only a command in backticks
 * shows the command in the `command` color, without the backticks, and is never wrapped. A command
 * in backticks inside a line shows the same way where the stream gets colors, and keeps its
 * backticks where it doesn't, so it stays set apart. Text {@link emphasize} marks shows in the
 * `emphasis` style where the stream gets colors, and plain where it doesn't. Prose wraps between
 * words and continues under the line's indent; a word longer than the line, such as a URL or a
 * path, and a command in backticks stay whole.
 *
 * @param text - Lines of text with the markup.
 * @param paint - The painter of the stream the text goes to.
 * @param width - The columns a line may take.
 */
export const formatText = (text: string, paint: Paint, width: number) =>
  text
    .split("\n")
    .map((line) => {
      const groups = COMMAND_LINE.exec(line)?.groups;

      if (groups?.command !== undefined) {
        return `${groups.indent ?? ""}${paint("command", groups.command)}`;
      }

      const indent = /^\s*/u.exec(line)?.[0] ?? "";

      const prose = renderEmphasis(
        line.slice(indent.length).replaceAll(INLINE_COMMAND, (span) => {
          const command = span.replaceAll(" ", NO_BREAK);

          return paint.colored
            ? paint("command", command.slice(1, -1))
            : command;
        }),
        paint
      );

      return wrapAnsi(prose, width - indent.length, { hard: false })
        .replaceAll(NO_BREAK, " ")
        .split("\n")
        .map((part) => `${indent}${part}`)
        .join("\n");
    })
    .join("\n");

// A placeholder such as <instance> stays as it is: the user replaces it before running the line.
const quoteWord = (word: string) =>
  /^[\w%+,./:=@-]+$/u.test(word) || /^<[\w-]+>$/u.test(word)
    ? word
    : `'${word.replaceAll("'", String.raw`'\''`)}'`;

/**
 * Joins the words of a command into a line a shell runs as is, once its placeholders, such as
 * `<instance>`, are replaced.
 *
 * @param words - The command's words.
 */
export const formatCommand = (words: readonly string[]) =>
  words.map(quoteWord).join(" ");

const LABEL_WIDTH = 16;

/**
 * Formats rows as labels in a column of 16 and their values. A value on several lines continues
 * under the first. Values are text a command did not write, so they are cleaned and never styled;
 * a value with `href` links to it where the stream shows hyperlinks.
 *
 * @param rows - The rows, in order.
 * @param paint - The painter of the stream the rows go to.
 */
export const formatRows = (rows: readonly Row[], paint: Paint) =>
  rows
    .map(([label, value]) => {
      const { text, href } =
        // oxlint-disable-next-line anti-slop/no-runtime-typeof -- It tells the two kinds of row value apart, not input of an unknown shape.
        typeof value === "string" ? { text: value, href: undefined } : value;

      const [first = "", ...rest] = plainText(cleanText(text)).split("\n");
      const indent = " ".repeat(LABEL_WIDTH);

      const shown =
        href === undefined ? first : paint.link(first, cleanText(href));

      return [
        `${paint("muted", `${label} `.padEnd(LABEL_WIDTH))}${shown}`,
        ...rest.map((line) => `${indent}${line}`),
      ].join("\n");
    })
    .join("\n");

const LIST_INDENT = "  ";

/**
 * Formats items as a list inside a message: one item per line, indented, with no bullets or tree
 * glyphs, so the text reads the same in a terminal and in a `--json` message. Line breaks inside
 * an item become spaces. With `limit`, the items past it become one "and N more" line.
 *
 * @param items - The items, in order.
 * @param options - `limit`, the most items to show.
 */
export const formatList = (
  items: readonly string[],
  { limit = Number.POSITIVE_INFINITY }: { limit?: number } = {}
) => {
  const shown = items.length > limit ? items.slice(0, limit) : items;
  const hidden = items.length - shown.length;

  return [
    ...shown.map((item) => cleanText(item).replaceAll(/\s*\n\s*/gu, " ")),
    ...(hidden > 0 ? [`and ${hidden} more`] : []),
  ]
    .map((line) => `${LIST_INDENT}${line}`)
    .join("\n");
};

/**
 * Names an instance in a message, a prompt or a receipt: its first alias, else its name, followed
 * by its tenant id for SaaS or its base URL for PaaS in parentheses, else its base URL alone.
 *
 * @param instance - The instance's base URL, its tenant id when it is SaaS, its name when known
 * and its aliases in the organization aio is logged in to.
 *
 * @example
 * formatInstance({ baseUrl, tenantId: "Hr4Q7QBoPtQF3U13Zn8qNE", aliases: ["sandbox-playground"] });
 * // "sandbox-playground (Hr4Q7QBoPtQF3U13Zn8qNE)"
 */
export const formatInstance = ({
  baseUrl,
  tenantId,
  name,
  aliases = [],
}: {
  baseUrl: string;
  tenantId?: string;
  name?: string;
  aliases?: readonly string[];
}) => {
  const label = aliases[0] ?? name;

  return label === undefined ? baseUrl : `${label} (${tenantId ?? baseUrl})`;
};
