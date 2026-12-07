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

import { Logger } from "tslog";

import { BEARER_TOKEN, MASK, SECRET_KEYS } from "#output/mask";

import type { ILogObj } from "tslog";
import type { OutputStream } from "#output/print";

// Above tslog's highest level (fatal, 6): tslog then skips every call before reading its arguments,
// which it would otherwise walk to mask them, getters included. Set with `setMinLevel`, because the
// `minLevel` setting warns on a level outside 0-6.
const SILENT = 7;

/**
 * Creates the diagnostics logger: tslog on `stream`, only when `enabled`, with secrets masked.
 * It writes readable lines on a terminal and JSON lines otherwise.
 *
 * @param options - `enabled` with `--verbose` or `DEBUG`, `stream` the command's stderr, and
 * `secretKeys` the plugin's own secret keys.
 */
export const createDiagnostics = (options: {
  enabled: boolean;
  stream: OutputStream;
  secretKeys?: readonly string[];
}) => {
  const logger = new Logger<ILogObj>({
    name: "aio-commerce",
    type: "hidden",
    stack: { capture: "off" },
    mask: {
      caseInsensitive: true,
      keys: [...SECRET_KEYS, ...(options.secretKeys ?? [])],
      placeholder: MASK,
      regex: [BEARER_TOKEN],
    },
  });

  if (!options.enabled) {
    return logger.setMinLevel(SILENT);
  }

  logger.attachTransport({
    format: options.stream.isTTY === true ? "pretty" : "json",
    write: (_record, line) => {
      options.stream.write(`${line}\n`);
    },
  });

  return logger;
};

/** The diagnostics logger of a command. Helpers outside the command class take it as a parameter. */
export type Diagnostics = ReturnType<typeof createDiagnostics>;
