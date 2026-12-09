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

import type { Interfaces } from "@oclif/core";

const DURATION = /^(?<amount>\d+)(?<unit>[hms])$/u;

const UNIT_MS = { h: 3_600_000, m: 60_000, s: 1000 };

// The longest delay `setTimeout` accepts, about 24.8 days.
const MAX_TIMEOUT_MS = 2_147_483_647;

/**
 * A flag with `options` that also takes older values, which help and shell completion don't
 * list, such as statuses a service still holds for old records. A value matches them in any case,
 * as it matches `options`; an error for a value outside both lists names only `options`.
 *
 * @param flag - The flag, with its `options`.
 * @param hiddenOptions - The older values it takes.
 *
 * @example
 * status: withHiddenOptions(Flags.string({ options: STATUSES, multiple: true }), OLD_STATUSES),
 */
export const withHiddenOptions = <T>(
  flag: Interfaces.OptionFlag<T>,
  hiddenOptions: readonly string[]
) => {
  // The list stays out of the flag's type, so oclif still infers the command's flags from it.
  const extended = { ...flag, hiddenOptions };
  const hidden: Interfaces.OptionFlag<T> = extended;

  return hidden;
};

/** How long a follow waits when `--timeout` is not given. */
export const DEFAULT_FOLLOW_TIMEOUT_MS = 300_000;

const parseDuration = async (input: string) => {
  const groups = DURATION.exec(input.trim())?.groups;
  const amount = Number(groups?.amount);
  const unit = groups?.unit;

  const ms =
    unit === "h" || unit === "m" || unit === "s"
      ? amount * UNIT_MS[unit]
      : Number.NaN;

  if (!(ms > 0 && ms <= MAX_TIMEOUT_MS)) {
    throw new Error(
      `Expected a duration such as 90s, 20m or 1h, but got "${input}".`
    );
  }

  return ms;
};

const timeout = (dependsOn: string[]) =>
  // No oclif default: oclif checks `dependsOn` against defaults too.
  Flags.custom<number>({
    dependsOn,
    description:
      "How long --follow waits, such as 90s, 20m or 1h (default: 5m). When it runs out, the command exits with code 4 and the operation keeps going.",
    helpValue: "<duration>",
    parse: parseDuration,
  })();

/**
 * The flags core's base command reads, spread into a command's `static flags`. A command that
 * follows an operation takes `follow`, or `followByDefault` when its last step needs the operation
 * to end. A command that changes something takes `dryRun`; one with a destructive step takes `yes`.
 * A command with `static enableJsonFlag = true` takes `json`, which replaces oclif's description of
 * `--json` with core's. To change a description, spread the flag:
 * `{ ...commerceFlags.follow.follow, description }`.
 */
export const commerceFlags = {
  /** `--json`, with core's description. */
  json: {
    json: Flags.boolean({
      description:
        "Print one JSON document on stdout, the result or the error, and no messages or prompts.",
      helpGroup: "GLOBAL",
    }),
  },
  /** `--follow`, and `--timeout`, which needs it. */
  follow: {
    follow: Flags.boolean({
      description:
        "Wait until the operation succeeds or fails, and show its progress.",
    }),
    timeout: timeout(["follow"]),
  },
  /** `--follow` on by default, with `--no-follow`, and `--timeout`. */
  followByDefault: {
    follow: Flags.boolean({
      allowNo: true,
      default: true,
      description:
        "Wait until the operation succeeds or fails, and show its progress.",
    }),
    timeout: timeout([]),
  },
  /**
   * `--timeout` for a command that waits for one answer instead of following an operation, such
   * as a single request: how long it waits, as a duration. It needs no `--follow`.
   * @param defaultMs - How long it waits without the flag, in milliseconds.
   */
  requestTimeout: (defaultMs: number) => ({
    timeout: Flags.custom<number>({
      default: defaultMs,
      // oclif's help would print the default in milliseconds.
      defaultHelp: async () => await Promise.resolve(`${defaultMs / 1000}s`),
      description: "How long to wait for an answer, such as 30s or 2m.",
      helpValue: "<duration>",
      parse: parseDuration,
    })(),
  }),
  /**
   * `-i, --instance`, the Commerce instance of a command outside the instance topic, which the
   * command's `requireInstance` resolves.
   */
  instance: {
    instance: Flags.string({
      char: "i",
      description: "The instance's base URL, tenant id or alias.",
      helpValue: "<instance>",
    }),
  },
  /** `--dry-run`. */
  dryRun: {
    "dry-run": Flags.boolean({
      description:
        "Run every read and check, and show what would change, without changing it.",
    }),
  },
  /** `-y, --yes`, which confirms a destructive step without a prompt. */
  yes: {
    yes: Flags.boolean({
      char: "y",
      description: "Skip the confirmation and go ahead.",
    }),
  },
};
