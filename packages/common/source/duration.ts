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

const DURATION = /^(?<amount>\d+)(?<unit>[hms])$/u;

const UNIT_MS = new Map([
  ["h", 3_600_000],
  ["m", 60_000],
  ["s", 1000],
]);

/** The longest delay `setTimeout` accepts, about 24.8 days. */
const MAX_TIMEOUT_MS = 2_147_483_647;

/**
 * Parses a duration such as `90s`, `20m` or `1h` into milliseconds.
 *
 * @param input - The duration as the user wrote it.
 *
 * @throws {Error} If the duration is not a positive whole number followed by `s`, `m` or
 * `h`, or is longer than a timer can wait.
 */
export const parseDuration = (input: string) => {
  const groups = DURATION.exec(input.trim())?.groups;
  const amount = Number(groups?.amount);
  const unitMs = UNIT_MS.get(groups?.unit ?? "");

  if (
    unitMs === undefined ||
    !(amount > 0) ||
    amount * unitMs > MAX_TIMEOUT_MS
  ) {
    throw new Error(
      `Expected a duration such as 90s, 20m or 1h, but got "${input}".`
    );
  }

  return amount * unitMs;
};
