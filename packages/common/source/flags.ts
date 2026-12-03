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

import { Flags } from "@oclif/core";

import { parseDuration } from "#duration";

/** How long `--follow` waits when `--timeout` is not given. */
export const DEFAULT_FOLLOW_TIMEOUT_MS = 300_000;

/**
 * `--follow` and `--timeout` of a command that starts or reads an asynchronous operation.
 * `--timeout` has no oclif default, because oclif checks `dependsOn` for defaults too.
 */
export const followFlags = {
  follow: Flags.boolean({
    description: "Follow the operation until it succeeds or fails.",
  }),
  timeout: Flags.custom<number>({
    dependsOn: ["follow"],
    description:
      "How long to follow before exiting with 4, such as 90s, 20m or 1h (default: 5m). The operation keeps going.",
    helpValue: "<duration>",
    parse: async (input) => await Promise.resolve(parseDuration(input)),
  })(),
};

/** `--dry-run` of a command that changes remote state or the CLI's own context. */
export const dryRunFlag = {
  "dry-run": Flags.boolean({
    description:
      "Run every read and check, and show what would change, without changing it.",
  }),
};

/** `-y` of a command with a destructive step, which accepts its confirmation. */
export const yesFlag = {
  yes: Flags.boolean({
    char: "y",
    description: "Confirm the destructive step without a prompt.",
  }),
};
