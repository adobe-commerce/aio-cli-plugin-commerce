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

import { cleanText } from "#lib/style";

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
