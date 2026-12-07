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

import { ux } from "@oclif/core";
import * as v from "valibot";

import type { Config } from "@oclif/core";

/** The color tokens of core's output. Users override them under `commerce` in aio's `theme.json`. */
const DEFAULT_COLORS = {
  command: "cyan",
  success: "green",
  warning: "yellow",
  error: "red",
  muted: "dim",
};

/** A color token: what a piece of text is, not which color it has. */
export type Token = keyof typeof DEFAULT_COLORS;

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
  theme: Config["theme"],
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
