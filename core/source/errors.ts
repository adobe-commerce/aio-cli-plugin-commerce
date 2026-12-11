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

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import { Errors } from "@oclif/core";

import type { Jsonifiable } from "type-fest";

/** The exit codes of the CLI conventions, by the name a {@link CommandError} gives them. */
export const EXIT_CODES = {
  failed: 1,
  usage: 2,
  "not-found": 3,
  "not-ready": 4,
  interrupted: 130,
} as const;

/**
 * How a command that throws a {@link CommandError} exits: 1, 2, 3, or 130 for Ctrl-C or a No at a
 * prompt, which prints the message as it is and no `--json` document.
 */
type Exit = "failed" | "usage" | "not-found" | "interrupted";

/** A label and its value, printed as one aligned row. A `{ text, href }` value links to `href`. */
export type Row = readonly [
  label: string,
  value: string | { text: string; href: string },
];

/** A command people can run next, printed on its own line under its label. */
export interface NextCommand {
  label: string;
  /** The command as its words, such as `["aio", "login"]`. Core quotes each word for the shell. */
  command: readonly string[];
}

/**
 * Data for scripts. A field that is `undefined` is left out of the `--json` document, as
 * `JSON.stringify` leaves it out.
 */
type ErrorDetails = { [key: string]: Jsonifiable | undefined } & {
  /** Which service caused the error, and its own code and message. */
  service?: { name: string; code?: string; message?: string };
};

/** The fields of a {@link CommandError}. */
interface CommandErrorFields {
  /** Kebab-case, documented by the plugin. A service's own code goes in `details.service`. */
  code: string;
  /** The headline. Backticks mark a command. */
  message: string;
  /**
   * What may have caused the failure when the command can only guess, each a question printed
   * under the headline, such as `Does your account have permission to do this?`.
   */
  possibleCauses?: readonly string[];
  /** What the user can do next, in a sentence. */
  hint?: string;
  /** Facts about the failure, printed as rows under the headline. */
  rows?: readonly Row[];
  /** Commands that recover from it, each printed on its own line. */
  next?: readonly NextCommand[];
  /** 1 by default. `usage` is 2, `not-found` is 3 and `interrupted` is 130. */
  exit?: Exit;
  /** Data for scripts, only in the `--json` document and in diagnostics, with secrets masked. */
  details?: ErrorDetails;
  /** Whether the same call may succeed later. A follow retries it; `false` by default. */
  retryable?: boolean;
  /** How long the service asked to wait before the call is tried again. */
  retryAfterMs?: number;
  /**
   * What a process the command ran printed while its output was kept, such as a package manager
   * under a spinner. It prints on stderr as it is, before the error, and never in the `--json`
   * document.
   */
  processOutput?: string;
}

/** Marks a {@link CommandError} of any copy of core. */
const COMMAND_ERROR = Symbol.for("@adobe/aio-cli-lib-commerce/CommandError");

/** An error a command reports to the user. The command exits with its `exit` code. */
export class CommandError extends Error {
  override readonly name: string = "CommandError";
  readonly [COMMAND_ERROR] = true;
  readonly code: string;
  readonly possibleCauses: readonly string[];
  readonly hint?: string;
  readonly rows: readonly Row[];
  readonly next: readonly NextCommand[];
  readonly exit: Exit;
  readonly details?: ErrorDetails;
  readonly retryable: boolean;
  readonly retryAfterMs?: number;
  readonly processOutput?: string;

  constructor(fields: CommandErrorFields, options?: ErrorOptions) {
    super(fields.message, options);

    this.code = fields.code;
    this.possibleCauses = fields.possibleCauses ?? [];
    this.hint = fields.hint;
    this.rows = fields.rows ?? [];
    this.next = fields.next ?? [];
    this.exit = fields.exit ?? "failed";
    this.details = fields.details;
    this.retryable = fields.retryable ?? false;
    this.retryAfterMs = fields.retryAfterMs;
    this.processOutput = fields.processOutput;
  }

  /**
   * Whether the value is a {@link CommandError} of any copy of core. A hook of another plugin
   * throws the class of its own copy, which is another class when npm installs core twice.
   *
   * @param value - What `instanceof` checks.
   */
  static override [Symbol.hasInstance](
    // oxlint-disable-next-line anti-slop/no-unknown-parameters -- `instanceof` passes any value.
    value: unknown
  ): value is CommandError {
    return value instanceof Error && COMMAND_ERROR in value;
  }

  /**
   * The error a command would report for what it caught, without ending the command: the first
   * {@link CommandError} among the error and its causes, else what `map` makes of one of them,
   * outermost first, else `unexpected-error` with the error's text.
   *
   * @param error - What was thrown.
   * @param map - Turns a service's error into the {@link CommandError} to report, or passes with `undefined`.
   */
  static from(
    // oxlint-disable-next-line anti-slop/no-unknown-parameters -- It takes whatever a `catch` caught.
    error: unknown,
    map?: (error: Error) => CommandError | undefined
  ) {
    return (
      classifyError(error, map) ??
      new CommandError(
        { code: "unexpected-error", message: stringifyError(error) },
        { cause: error }
      )
    );
  }
}

/**
 * The {@link CommandError} among the error and its causes, else what `map` makes of one of them,
 * outermost first. `undefined` when neither applies.
 *
 * @param error - What was thrown.
 * @param map - The command's mapper of service errors.
 */
export const classifyError = (
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- It takes whatever a `catch` caught.
  error: unknown,
  map?: (error: Error) => CommandError | undefined
) => {
  const chain: Error[] = [];

  for (
    let current: unknown = error;
    current instanceof Error;
    current = current.cause
  ) {
    chain.push(current);
  }

  const own = chain.find((item) => item instanceof CommandError);

  if (own !== undefined) {
    return own;
  }

  return chain
    .values()
    .map((item) => map?.(item))
    .find((mapped) => mapped !== undefined);
};

/** An exit that oclif and aio's launcher end the process with, printing nothing. */
export const silentExit = (code: number) => {
  const exit = new Errors.ExitError(code);

  // aio's launcher passes this to its own copy of oclif's `handle`, where `instanceof ExitError`
  // fails for this copy's error, so it would print "EEXIT: <code>". This flag stops that.
  exit.skipOclifErrorHandling = true;

  return exit;
};
