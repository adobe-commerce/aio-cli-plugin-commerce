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

import { log as clackLog } from "@clack/prompts";
import * as v from "valibot";

import { CommandError } from "#errors";
import {
  cleanText,
  formatCommand,
  formatRows,
  formatText,
  widthOf,
} from "#output/format";
import { maskSecrets, maskText } from "#output/mask";

import type { OutputStream } from "#output/print";
import type { Paint } from "#output/style";

const trackerSchema = v.object({
  bugs: v.union([
    v.string(),
    v.pipe(
      v.object({ url: v.string() }),
      v.transform((bugs) => bugs.url)
    ),
  ]),
});

const clean = (line: string) => maskText(cleanText(line));

/** The `--json` document of a failure. */
interface ErrorDocument {
  error: {
    code: string;
    message: string;
    possibleCauses?: string[];
    hint?: string;
    next: { command: string; argv: readonly string[] }[];
    retryable: boolean;
    retryAfterMs?: number;
    /** The error's details, masked. */
    details?: unknown;
  };
}

/** Where a failure goes, and what may not show in it. */
interface FailureOutput {
  json: boolean;
  stderr: OutputStream;
  paint: Paint;
  secretKeys: readonly string[];
  /** Prints the `--json` document. */
  logJson: (document: ErrorDocument) => void;
  /** Says whether a prompt ended since the last output, and forgets it. */
  promptEnded: () => boolean;
  /** Whether a prompt or a follow ran, which puts clack's guide line above the error instead of a blank line. */
  rail: boolean;
}

/**
 * Prints a failure as the conventions shape it: the `--json` error document, or the message, its
 * possible causes, its rows, the hint and the next commands on stderr. An interruption prints no
 * document and no error mark. The output a process printed while it was kept shows indented under
 * the message and its rows. Everything printed is masked and cleaned of escape sequences.
 *
 * @param failure - The error the command reports.
 * @param output - The streams and the secret keys.
 */
export const reportFailure = (failure: CommandError, output: FailureOutput) => {
  const message = clean(failure.message);
  const possibleCauses = failure.possibleCauses.map(clean);
  const hint = failure.hint === undefined ? undefined : clean(failure.hint);

  const next = failure.next.map((item) => ({
    label: item.label,
    command: item.command.map(clean),
  }));

  if (failure.exit !== "interrupted" && output.json) {
    output.logJson({
      error: {
        code: failure.code,
        message,
        possibleCauses:
          possibleCauses.length === 0 ? undefined : possibleCauses,
        hint,
        next: next.map(({ command }) => ({
          command: formatCommand(command),
          argv: command,
        })),
        retryable: failure.retryable,
        retryAfterMs: failure.retryAfterMs,
        details:
          failure.details === undefined
            ? undefined
            : maskSecrets(failure.details, output.secretKeys),
      },
    });

    return;
  }

  const { stderr, paint } = output;

  const heading = [message, ...possibleCauses].join("\n");

  const blocks = [
    failure.rows.length === 0
      ? heading
      : `${heading}\n${maskText(formatRows(failure.rows, paint))}`,
    failure.processOutput
      ?.trimEnd()
      .split("\n")
      .map((line) => `  ${clean(line)}`)
      .join("\n"),
    hint,
    ...next.map(
      ({ label, command }) => `${label}\n\`${formatCommand(command)}\``
    ),
  ].filter((block) => block !== undefined && block !== "");

  const text = formatText(blocks.join("\n\n"), paint, widthOf(stderr) - 3);
  const prompted = output.promptEnded();

  if (failure.exit === "interrupted") {
    stderr.write(prompted ? `\n${text}\n` : `${text}\n`);
  } else {
    if (!output.rail) {
      stderr.write("\n");
    }

    // Off the rail, spaces take the place of clack's guide before each line after the first.
    clackLog.error(
      text,
      output.rail
        ? { output: stderr, spacing: 1 }
        : { output: stderr, spacing: 0, secondarySymbol: " " }
    );
  }
};

/** The command and the versions an unexpected error names. */
interface FailedCommand {
  words: readonly string[];
  plugin?: { name: string; version: string; pjson: object };
  aioVersion: string;
}

/**
 * The `unexpected-error` for an error nothing maps: a bug, reported with the versions and where to
 * report it. Its message leaves out the error's own, which may hold secrets; `--verbose` shows it.
 *
 * @param error - What the command threw.
 * @param command - The command, its plugin and aio's version.
 */
export const unexpectedFailure = (error: Error, command: FailedCommand) => {
  const { plugin } = command;
  const parsed = v.safeParse(trackerSchema, plugin?.pjson);

  const versions = {
    plugin: `${plugin?.name ?? "unknown"}@${plugin?.version ?? "unknown"}`,
    aio: command.aioVersion,
    node: process.version,
  };

  return new CommandError(
    {
      code: "unexpected-error",
      message: `Unexpected error in ${command.words.join(" ")}. This is a bug.`,
      rows: [
        ["Plugin", versions.plugin],
        ["aio", versions.aio],
        ["Node", versions.node],
        ...(parsed.success
          ? [["Report it at", parsed.output.bugs] as const]
          : []),
      ],
      hint: "Run it again with --verbose to see the error, and include that output in the report.",
      details: versions,
    },
    { cause: error }
  );
};
