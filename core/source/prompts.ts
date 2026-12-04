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

import { CommandError, EXIT_CODES } from "#errors";
import { isLiveTerminal } from "#output/streams";
import type { Output } from "#output/streams";

/** What a prompt needs to know about the command it runs in. */
export interface PromptContext {
  output: Output;
  /** Whether the command runs with `--json`. */
  json: boolean;
}

/**
 * Whether the command may prompt: stdin and stdout are terminals, `--json` is off and `CI` is
 * unset.
 *
 * @param context - The command's output and whether `--json` is on.
 */
export const canPrompt = (context: PromptContext) =>
  !context.json &&
  context.output.stdin.isTTY === true &&
  isLiveTerminal(context.output);

/**
 * Checks that the command can prompt for a missing input.
 *
 * @param context - The command's output and whether `--json` is on.
 * @param flag - The flag that gives the input without a prompt, without its dashes.
 *
 * @throws {CommandError} `missing-input` with exit code 2 if it can't.
 */
export const requireInput = (context: PromptContext, flag: string) => {
  if (!canPrompt(context)) {
    throw new CommandError({
      code: "missing-input",
      exitCode: EXIT_CODES.USAGE,
      message: `Missing \`--${flag}\`.`,
      hint: `Pass \`--${flag}\` when there is no terminal to prompt in.`,
    });
  }
};

/**
 * Checks that the command can ask to confirm a destructive step.
 *
 * @param context - The command's output and whether `--json` is on.
 * @param hint - What to do instead, such as checking the target with `--dry-run` before `-y`.
 *
 * @throws {CommandError} `confirmation-required` with exit code 2 if it can't.
 */
export const requireConfirmation = (
  context: PromptContext,
  hint = "Add `-y` to confirm."
) => {
  if (!canPrompt(context)) {
    throw new CommandError({
      code: "confirmation-required",
      exitCode: EXIT_CODES.USAGE,
      message: "This step needs confirmation.",
      hint,
    });
  }
};

/**
 * Returns the answer of a clack prompt, or ends the command with exit code 130 and no output when
 * the user cancelled it with Ctrl-C.
 *
 * @param answer - What the prompt returned.
 *
 * @throws {CommandError} `cancelled` with exit code 130 if the prompt was cancelled.
 */
export const answerOrExit = <T>(answer: T | typeof CANCEL_SYMBOL) => {
  if (isCancel(answer)) {
    throw new CommandError({
      code: "cancelled",
      exitCode: EXIT_CODES.INTERRUPTED,
      message: "",
    });
  }

  return answer;
};
