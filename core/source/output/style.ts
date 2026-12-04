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

import { styleText } from "node:util";

import { wrapAnsi } from "fast-wrap-ansi";

/**
 * Styles a value people may copy, such as an id, a version, a URL or a command.
 *
 * @param text - The text to show in cyan.
 */
export const value = (text: string) => styleText("cyan", text);

const CODE_SPAN = /`(?<code>[^`]+)`/gu;

/**
 * Shows each `code` span of a message, such as a command, in cyan without its backticks. Without
 * colors the backticks stay.
 *
 * @param message - A message with `code` spans in backticks.
 */
export const formatMessage = (message: string) =>
  message.replaceAll(CODE_SPAN, (span, code: string) => {
    const styled = value(code);

    return styled === code ? span : styled;
  });

const BRANCHES = ["├── ", "└── "] as const;

/**
 * Draws a list of items as the branches of a tree, one per line.
 *
 * @param items - One branch each, in order.
 */
export const formatTree = (items: string[]) =>
  items
    .map(
      (item, index) =>
        `  ${BRANCHES[index === items.length - 1 ? 1 : 0]}${item}`
    )
    .join("\n");

/**
 * Wraps each line to `width` columns. A wrapped line continues under its text, past its indent and
 * tree branch; only a word longer than the line is cut. A wrapped branch keeps the trunk of the
 * tree going when more branches follow.
 *
 * @param text - Lines, which may be indented or be branches of a tree.
 * @param width - The columns of a line.
 */
export const wrapText = (text: string, width: number) =>
  text
    .split("\n")
    .flatMap((line) => {
      const indent = line.slice(0, line.length - line.trimStart().length);

      const branch =
        BRANCHES.find((start) => line.startsWith(start, indent.length)) ?? "";

      const prefix = `${indent}${branch}`;
      const continuation = `${indent}${branch.startsWith("├") ? "│   " : " ".repeat(branch.length)}`;

      const [first, ...rest] = wrapAnsi(
        line.slice(prefix.length),
        width - prefix.length,
        { hard: true }
      ).split("\n");

      return [
        `${prefix}${first ?? ""}`,
        ...rest.map((continued) => `${continuation}${continued}`),
      ];
    })
    .join("\n");
