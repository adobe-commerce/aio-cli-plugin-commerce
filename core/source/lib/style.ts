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

import { ux } from "@oclif/core";
import { wrapAnsi } from "fast-wrap-ansi";
import * as v from "valibot";

/** The color tokens of core's output. Users override them under `commerce` in aio's `theme.json`. */
const DEFAULT_COLORS = {
  command: "cyan",
  success: "green",
  warning: "yellow",
  error: "red",
  muted: "dim",
};

/** A color token: what a piece of text is, not which color it has. */
type Token = keyof typeof DEFAULT_COLORS;

const themeSchema = v.object({
  commerce: v.partial(
    v.object({
      command: v.string(),
      success: v.string(),
      warning: v.string(),
      error: v.string(),
      muted: v.string(),
    })
  ),
});

/** Colors text by its token, or returns it as it is where the stream gets no colors. */
export type Paint = (token: Token, text: string) => string;

/**
 * Creates the painter of one stream. A stream gets colors when it is a terminal or `FORCE_COLOR`
 * is set, and never with `NO_COLOR` or a disabled aio theme.
 *
 * @param stream - The stream the text goes to.
 * @param theme - oclif's `config.theme`, aio's `theme.json`. Its `commerce` key overrides the defaults.
 * @param disabled - Whether `AIO_DISABLE_THEME` is set.
 */
export const createPaint = (
  stream: { isTTY?: boolean },
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- A user's theme.json, checked here.
  theme: unknown,
  disabled: boolean
) => {
  const force = process.env.FORCE_COLOR;
  const forced = force !== undefined && force !== "0";

  const colored =
    !disabled &&
    (process.env.NO_COLOR ?? "") === "" &&
    (forced || (force === undefined && stream.isTTY === true));

  const parsed = v.safeParse(themeSchema, theme);

  const overrides = parsed.success ? parsed.output.commerce : undefined;
  const colors = { ...DEFAULT_COLORS, ...overrides };

  const paint: Paint = (token, text) =>
    colored ? ux.colorize(colors[token], text) : text;

  return paint;
};

const COMMAND_LINE = /^(?<indent>\s*)`(?<command>[^`]+)`\s*$/u;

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
 * Renders core's text markup and wraps the prose. A line that holds only a command in backticks
 * shows the command in the `command` color, without the backticks, and is never wrapped. Every
 * other backtick stays as written. Prose wraps between words and continues under the line's
 * indent; a word longer than the line, such as a URL or a path, stays whole.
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

      return wrapAnsi(line.slice(indent.length), width - indent.length, {
        hard: false,
      })
        .split("\n")
        .map((part) => `${indent}${part}`)
        .join("\n");
    })
    .join("\n");

const quoteWord = (word: string) =>
  /^[\w%+,./:=@-]+$/u.test(word)
    ? word
    : `'${word.replaceAll("'", String.raw`'\''`)}'`;

/**
 * Joins the words of a command into a line a shell runs as is.
 *
 * @param words - The command's words.
 */
export const formatCommand = (words: readonly string[]) =>
  words.map(quoteWord).join(" ");
