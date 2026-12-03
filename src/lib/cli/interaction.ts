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

import { isCancel } from "@clack/prompts";
import type { CANCEL_SYMBOL } from "@clack/prompts";

import { CommandError } from "#source/lib/cli/error";

/** The external conditions that permit an interactive prompt. */
export interface Interaction {
  stdin: boolean;
  stdout: boolean;
  json: boolean;
  ci: boolean;
}

/** Prompts are allowed only on a full terminal outside JSON and CI. */
export const canPrompt = (context: Interaction) =>
  context.stdin && context.stdout && !context.json && !context.ci;

/** Require a terminal before filling missing input or confirming a change. */
export const requirePrompt = (
  json: boolean,
  flag: string,
  confirmation = false
) => {
  if (
    !canPrompt({
      stdin: process.stdin.isTTY,
      stdout: process.stdout.isTTY,
      json,
      ci: process.env.CI !== undefined,
    })
  ) {
    throw new CommandError(
      confirmation ? "confirmation-required" : "missing-input",
      confirmation ? "Deletion requires confirmation." : `Missing --${flag}.`,
      confirmation
        ? "Review --dry-run, then add -y to confirm this exact target."
        : `Pass --${flag} explicitly when prompts are unavailable.`,
      2
    );
  }
};

/** Convert clack cancellation into a silent, explicit exit 130. */
export const promptValue = <T>(value: T | typeof CANCEL_SYMBOL) => {
  if (isCancel(value)) {
    throw new CommandError("cancelled", "", "", 130);
  }

  return value;
};
