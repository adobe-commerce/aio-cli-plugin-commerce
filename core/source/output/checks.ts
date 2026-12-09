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

import stringWidth from "fast-string-width";

import { cleanText, formatCommand, formatText, NO_BREAK } from "#output/format";

import type { NextCommand } from "#errors";
import type { Paint } from "#output/style";

/** One check of a diagnosis, as `doctor` commands report it. */
export interface Check {
  /** The check's id, as `--json` reports it. */
  name: string;
  /** What people read in place of the name. */
  label?: string;
  /** The heading the check prints under, such as the kind of thing it reads. */
  group?: string;
  status: "passed" | "failed" | "skipped" | "warning";
  /** What the check found, or why it was skipped. */
  message?: string;
  /**
   * What may have caused a failure or a warning when the check can only guess, each a question
   * printed under its line, before what helps.
   */
  possibleCauses?: readonly string[];
  /** What to do when it did not pass and no command helps. */
  remediation?: string;
  /** Commands that help with what it found. */
  next?: readonly NextCommand[];
  /** The command that fixes what the check found, which makes the check fixable. Its label is `Fix` by default. */
  fix?: { label?: string; command: readonly string[] };
  /** How long the check took, in milliseconds. */
  durationMs?: number;
}

const GLYPHS = {
  passed: ["✔", "success"],
  failed: ["✖", "error"],
  warning: ["!", "warning"],
  skipped: ["–", "muted"],
} as const;

const SUMMARY_ORDER = ["failed", "passed", "warning", "skipped"] as const;

const RESULT_ORDER = ["failed", "warning", "passed", "skipped"] as const;

// The command stays whole when the line wraps.
const formatStep = ({ label, command }: NextCommand, paint: Paint) =>
  `${label.replace(/[.:]$/u, "")} with ${paint("command", formatCommand(command.map(cleanText)).replaceAll(" ", NO_BREAK))}`;

const formatCheck = (
  check: Check,
  width: number,
  paint: Paint,
  columns: number
) => {
  const label = check.label ?? check.name;
  const [glyph, token] = GLYPHS[check.status];

  let { message } = check;

  if (check.status === "skipped") {
    message = message === undefined ? "skipped" : `skipped, ${message}`;
  }

  const [finding, ...more] =
    message === undefined ? [] : cleanText(message).split("\n");

  const head = `${paint(token, glyph)} ${label}`;

  const steps = [
    ...(check.fix === undefined
      ? []
      : [{ label: check.fix.label ?? "Fix", command: check.fix.command }]),
    ...(check.next ?? []),
  ].map((step) => formatStep(step, paint));

  const help = [
    ...(check.possibleCauses ?? []).map(cleanText),
    ...(steps.length > 0 || check.remediation === undefined
      ? steps
      : cleanText(check.remediation).split("\n")),
  ];

  // The glyph and a space, the label column and two spaces.
  const indent = " ".repeat(width + 4);
  const wrap = (line: string) => formatText(`${indent}${line}`, paint, columns);

  const lines = [
    ...more,
    ...(check.status === "failed" || check.status === "warning" ? help : []),
  ].map(wrap);

  if (finding === undefined) {
    return [head, ...lines];
  }

  const first = `${head}${" ".repeat(width - stringWidth(label))}  `;

  return [`${first}${wrap(finding).slice(indent.length)}`, ...lines];
};

const formatSummary = (checks: readonly Check[], paint: Paint) => {
  const counts = SUMMARY_ORDER.flatMap((status) => {
    const count = checks.filter((check) => check.status === status).length;

    return count > 0 ? [`${count} ${status}`] : [];
  });

  const total =
    checks.length > 1 && checks.every((check) => check.status === "passed")
      ? `All ${checks.length} checks passed.`
      : `${counts.join(", ")}.`;

  const fixable = checks.flatMap(({ status, fix }) =>
    fix !== undefined && (status === "failed" || status === "warning")
      ? [formatCommand(fix.command.map(cleanText))]
      : []
  );

  const [command] = fixable;

  if (command === undefined) {
    return total;
  }

  return fixable.every((other) => other === command)
    ? `${total} ${fixable.length} can be fixed with ${paint("command", command)}.`
    : `${total} ${fixable.length} can be fixed.`;
};

/**
 * Formats checks: per check, a status glyph, its label and what it found on one line, then, when
 * it failed or warns, one line per command that helps, or its remediation when none does. Checks
 * with a group print under its heading, a blank line between groups. Inside a group, failed checks
 * come first, then warnings, passed and skipped checks, each result after a blank line. A last
 * line counts each status and the checks a command can fix.
 *
 * @param checks - The checks, in the order they ran.
 * @param paint - The painter of the stream the checks go to.
 * @param columns - The columns a line may take. A finding or help line wider than that wraps
 *   between words and continues under the finding's column.
 */
export const formatChecks = (
  checks: readonly Check[],
  paint: Paint,
  columns: number
) => {
  const width = Math.max(
    ...checks.map((check) => stringWidth(check.label ?? check.name))
  );

  const groups = [...new Set(checks.map((check) => check.group))].map(
    (group) => {
      const grouped = checks.filter((check) => check.group === group);

      const results = RESULT_ORDER.flatMap((status) => {
        const lines = grouped
          .filter((check) => check.status === status)
          .flatMap((check) => formatCheck(check, width, paint, columns));

        return lines.length === 0 ? [] : [lines.join("\n")];
      });

      const body = results.join("\n\n");

      return group === undefined ? body : `${group}\n${body}`;
    }
  );

  return [...groups, formatSummary(checks, paint)].join("\n\n");
};
