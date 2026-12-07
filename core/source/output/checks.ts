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

import { cleanText, formatCommand } from "#output/format";

import type { NextCommand } from "#errors";
import type { Paint } from "#output/style";

/** One check of a diagnosis, as `doctor` commands report it. */
export interface Check {
  name: string;
  status: "passed" | "failed" | "skipped" | "warning";
  /** What the check found. */
  message?: string;
  /** What to do when it did not pass. */
  remediation?: string;
  /** Commands that fix what it found, each printed under its label. */
  next?: readonly NextCommand[];
}

const STATUS_TOKENS = {
  passed: "success",
  failed: "error",
  skipped: "muted",
  warning: "warning",
} as const;

// The status word, padded to 8, and two spaces.
const DETAIL_INDENT = " ".repeat(10);

/**
 * Formats checks: a status word and the check's name per line, its message, remediation and next
 * commands under it, then a line that counts each status.
 *
 * @param checks - The checks, in the order they ran.
 * @param paint - The painter of the stream the checks go to.
 */
export const formatChecks = (checks: readonly Check[], paint: Paint) => {
  const lines = checks.flatMap((check) => {
    const details = [check.message, check.remediation]
      .filter((detail) => detail !== undefined)
      .flatMap((detail) => cleanText(detail).split("\n"));

    const next = (check.next ?? []).flatMap(({ label, command }) => [
      label,
      paint("command", formatCommand(command.map(cleanText))),
    ]);

    return [
      `${paint(STATUS_TOKENS[check.status], check.status.padEnd(8))}  ${check.name}`,
      ...[...details, ...next].map((line) => `${DETAIL_INDENT}${line}`),
    ];
  });

  const counts = (["passed", "failed", "warning", "skipped"] as const).flatMap(
    (status) => {
      const count = checks.filter((check) => check.status === status).length;

      return count > 0 ? [`${count} ${status}`] : [];
    }
  );

  return [...lines, "", `${counts.join(", ")}.`].join("\n");
};
