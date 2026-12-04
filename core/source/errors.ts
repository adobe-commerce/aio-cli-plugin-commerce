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

import { ERROR_BRANDS, hasBrand } from "#brands";
import { stringifyError } from "#error-text";
import type { Data } from "#mask";

// The key of the static property that holds a class's own brand, as the Commerce SDK's errors
// declare it. Classes reach it through `CommandError.brandKey`.
const BRAND_KEY: unique symbol = Symbol.for(
  "@adobe/aio-commerce-sdk/error-brand"
);

/** The exit codes of the CLI conventions. */
export const EXIT_CODES = {
  FAILED: 1,
  USAGE: 2,
  NOT_FOUND: 3,
  NOT_READY: 4,
  INTERRUPTED: 130,
} as const;

/** An exit code of {@link EXIT_CODES}. */
export type ExitCode = (typeof EXIT_CODES)[keyof typeof EXIT_CODES];

/** The error codes of the CLI itself that every plugin shares. Plugins add their own. */
export type CommonErrorCode =
  | "cancelled"
  | "confirmation-required"
  | "invalid-usage"
  | "missing-input"
  | "not-logged-in"
  | "unexpected-error";

/** The fields of a {@link CommandError}. */
interface CommandErrorFields {
  /**
   * Printed as `error.code`: a {@link CommonErrorCode}, a plugin's own kebab-case code, or a code
   * a service sent, unchanged.
   */
  code: CommonErrorCode | (string & Record<never, never>);
  /** What went wrong, for people. An empty message prints nothing, as for a cancelled prompt. */
  message: string;
  /** What the user can do next, printed on its own line. */
  hint?: string;
  /** The exit code of the command, 1 by default. */
  exitCode?: ExitCode;
  /** Data a script can use, such as the state of the resource. Secrets are masked before printing. */
  details?: Data;
  /** Whether the same call may succeed if it is tried again, for polling. */
  retryable?: boolean;
  /** How long the service asked to wait before trying again. */
  retryAfterMs?: number;
  /** The HTTP status of the failed call, when there was one. */
  status?: number;
}

/**
 * An error a command reports to the user. The command exits with its `exitCode`. It carries the
 * Commerce SDK's error brands, so `instanceof CommandError` also matches an error from another
 * plugin's copy of this package.
 */
export class CommandError extends Error {
  /**
   * The key of a class's own brand, which identifies it across copies of its code. A subclass
   * declares `static override readonly [CommandError.brandKey] = Symbol.for("<its name>")` to be
   * recognized by `instanceof` in the same way.
   */
  static readonly brandKey: typeof BRAND_KEY = BRAND_KEY;

  /** Identifies the class across copies of this package. See {@link CommandError.brandKey}. */
  static readonly [BRAND_KEY]: symbol = Symbol.for(
    "@adobe/aio-commerce-sdk/CommandError"
  );

  override readonly name: string = "CommandError";
  /** Printed as `error.code`. */
  readonly code: string;
  /** What the user can do next. */
  readonly hint?: string;
  /** The exit code of the command. */
  readonly exitCode: ExitCode;
  /** Data a script can use, printed with secrets masked. */
  readonly details?: Data;
  /** Whether the same call may succeed if it is tried again. */
  readonly retryable: boolean;
  /** How long the service asked to wait before trying again. */
  readonly retryAfterMs?: number;
  /** The HTTP status of the failed call. */
  readonly status?: number;

  constructor(fields: CommandErrorFields, options?: ErrorOptions) {
    super(fields.message, options);

    this.code = fields.code;
    this.hint = fields.hint;
    this.exitCode = fields.exitCode ?? EXIT_CODES.FAILED;
    this.details = fields.details;
    this.retryable = fields.retryable ?? false;
    this.retryAfterMs = fields.retryAfterMs;
    this.status = fields.status;

    const brands = new Set([CommandError[BRAND_KEY]]);

    // `new.target` may be any function, through `Reflect.construct`, so the walk also stops at the
    // end of the prototype chain.
    let target: typeof CommandError | null = new.target;

    while (target !== null && target !== CommandError) {
      if (Object.hasOwn(target, BRAND_KEY)) {
        brands.add(target[BRAND_KEY]);
      }

      // SAFETY: a class in the chain is read only for a brand of its own, which only a subclass
      // of CommandError declares.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- See the SAFETY note.
      target = Object.getPrototypeOf(target) as typeof CommandError | null;
    }

    Object.defineProperty(this, ERROR_BRANDS, { value: brands });
  }

  /**
   * Whether the value is an instance of the class: by its prototype, or, for a class with a brand
   * of its own, by the brands an error from another copy of the class or another realm carries.
   *
   * @param value - The value on the left of `instanceof`.
   */
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- `instanceof` passes any value.
  static override [Symbol.hasInstance](value: unknown) {
    // `this` is the class on the right of `instanceof`, which may be a subclass.
    if (Function.prototype[Symbol.hasInstance].call(this, value)) {
      return true;
    }

    return Object.hasOwn(this, BRAND_KEY) && hasBrand(value, this[BRAND_KEY]);
  }
}

/** Turns an error of a service a plugin calls into the {@link CommandError} it reports. */
export type ErrorMapper = (error: Error) => CommandError | undefined;

/** The error and its causes, outermost first. */
const causeChain = (error: Error) => {
  const chain: Error[] = [];

  for (
    let current: unknown = error;
    current instanceof Error;
    current = current.cause
  ) {
    chain.push(current);
  }

  return chain;
};

/**
 * Turns anything a command threw into the {@link CommandError} it reports: the first one among the
 * error and its causes, so a client that wraps one keeps its code and hint. Else what a mapper
 * makes of the error or a cause, outermost first. Else `unexpected-error` with the error's own
 * message.
 *
 * @param error - What the command threw.
 * @param mappers - The plugin's mappers for the errors of the services it calls.
 */
export const toCommandError = (
  error: Error,
  mappers: readonly ErrorMapper[] = []
) => {
  const chain = causeChain(error);

  const own = chain.find(
    (current): current is CommandError => current instanceof CommandError
  );

  if (own !== undefined) {
    return own;
  }

  for (const current of chain) {
    for (const mapper of mappers) {
      const mapped = mapper(current);

      if (mapped !== undefined) {
        return mapped;
      }
    }
  }

  return new CommandError(
    { code: "unexpected-error", message: stringifyError(error) },
    { cause: error }
  );
};
