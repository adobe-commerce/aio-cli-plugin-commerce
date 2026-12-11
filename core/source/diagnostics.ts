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

import { Logger } from "tslog";
import * as v from "valibot";

import { cleanText, plainText } from "#output/format";
import { BEARER_TOKEN, MASK, SECRET_KEYS, SECRET_PAIR } from "#output/mask";
import { createPaint } from "#output/style";

import type { Interfaces } from "@oclif/core";
import type { IMeta } from "tslog";
import type { OutputStream } from "#output/print";
import type { Paint } from "#output/style";

// Above tslog's highest level (fatal, 6): tslog then skips every call before reading its arguments,
// which it would otherwise walk to mask them, getters included. Set with `setMinLevel`, because the
// `minLevel` setting warns on a level outside 0-6.
const SILENT = 7;

/** How much of an error response's body that isn't JSON a request line keeps. */
const BODY_LIMIT = 2000;

const jsonSchema = v.pipe(v.string(), v.parseJson());

const TIME = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  fractionalSecondDigits: 3,
});

// tslog's level ids.
const WARN = 4;
const ERROR = 5;

const NEEDS_QUOTES = /^$|[\s"=]/u;

/**
 * Formats a field's value. An empty string, a string with a space, a quote or `=`, and any value
 * that isn't a string show as JSON.
 *
 * @param value - The value, of any type.
 */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- A field holds whatever a caller logged.
const formatValue = (value: unknown) =>
  // oxlint-disable-next-line anti-slop/no-runtime-typeof -- A field holds whatever a caller logged.
  typeof value === "string" && !NEEDS_QUOTES.test(value)
    ? value
    : JSON.stringify(value);

/**
 * Formats an error as its stack, then the stack of each cause.
 *
 * @param error - The masked error.
 */
const formatError = (error: Error) => {
  const stacks = [error.stack ?? String(error)];

  for (let { cause } = error; cause instanceof Error; { cause } = cause) {
    stacks.push(cause.stack ?? String(cause));
  }

  return stacks.join("\nCaused by ");
};

/**
 * Formats a record as a terminal line with the local time, the level from warn up, the message and
 * each field as `key=value`. A logged error adds its stack.
 *
 * @param meta - The record's tslog meta.
 * @param values - What the record logged, already masked.
 * @param paint - The painter of the stream the line goes to.
 */
const formatLine = (meta: IMeta, values: readonly unknown[], paint: Paint) => {
  const level =
    meta.logLevelId >= WARN
      ? [
          paint(
            meta.logLevelId >= ERROR ? "error" : "warning",
            meta.logLevelName
          ),
        ]
      : [];

  const logged = values.flatMap((value) => {
    // oxlint-disable-next-line anti-slop/no-runtime-typeof -- It takes whatever a caller logged.
    if (typeof value !== "object" || value === null) {
      return [cleanText(String(value))];
    }

    // tslog passes an error as an object that holds the masked error in `nativeError`. Only its stack
    // is read: tslog's clones of its other properties, such as a ky error's request, throw when inspected.
    if ("nativeError" in value && value.nativeError instanceof Error) {
      return [cleanText(formatError(value.nativeError))];
    }

    // A JSON line leaves out undefined fields too.
    return Object.entries(value)
      .filter(([, field]) => field !== undefined)
      .map(
        ([key, field]) =>
          `${paint("muted", `${cleanText(key)}=`)}${cleanText(formatValue(field))}`
      );
  });

  return [paint("muted", TIME.format(meta.date)), ...level, ...logged].join(
    " "
  );
};

/**
 * Creates the diagnostics logger: tslog on `stream`, only with `verbose` or `DEBUG`, with secrets
 * masked. It writes lines in aio's theme on a terminal and JSON lines otherwise. A command has its
 * own `diagnostics`; this one is for code that runs without a command, such as an oclif hook.
 *
 * @param options - `config` the oclif config, `stream` where the lines go, such as stderr,
 * `verbose` whether `--verbose` was given, and `secretKeys` the plugin's own secret keys.
 *
 * @example
 * const diagnostics = createDiagnostics({ config, stream: process.stderr });
 */
export const createDiagnostics = (options: {
  config: Interfaces.Config;
  stream: OutputStream;
  verbose?: boolean;
  secretKeys?: readonly string[];
}) => {
  const paint = createPaint(options.stream, options.config);

  // tslog puts its meta under `_logMeta` on every record.
  const logger = new Logger<{ _logMeta: IMeta }>({
    name: "aio-commerce",
    type: "hidden",
    stack: { capture: "off" },
    mask: {
      caseInsensitive: true,
      keys: [...SECRET_KEYS, ...(options.secretKeys ?? [])],
      placeholder: MASK,
      // Bearer first, or the pair would mask only the word Bearer in `authorization: Bearer <token>`.
      regex: [BEARER_TOKEN, SECRET_PAIR],
    },
  });

  const enabled = options.verbose === true || (process.env.DEBUG ?? "") !== "";

  if (!enabled) {
    return logger.setMinLevel(SILENT);
  }

  logger.attachTransport({
    format:
      options.stream.isTTY === true
        ? (record) => {
            const { _logMeta: meta, ...logged } = record;

            // tslog spreads an error logged alone onto the record.
            return formatLine(
              meta,
              "nativeError" in logged ? [logged] : Object.values(logged),
              paint
            );
          }
        : "json",
    // A logged error's message may hold the marks of `emphasize`, which no diagnostic shows.
    write: (_record, line) => {
      options.stream.write(`${plainText(line)}\n`);
    },
  });

  return logger;
};

/** The diagnostics logger of a command. Helpers outside the command class take it as a parameter. */
export type Diagnostics = ReturnType<typeof createDiagnostics>;

/** The parts of a ky request that its log lines read. */
interface SentRequest {
  request: Request;
  /** ky passes the same object to every hook of a request and its retries. */
  options: object;
}

/**
 * Creates ky hooks that log each request on `diagnostics`: one line per response with the
 * method, the URL, the status, the duration and the service's `x-request-id`, plus the body when
 * the status is an error, and one line per retry with the reason and, after a response, the wait
 * before it. A plugin passes them to its ky client after the hooks that authenticate the request.
 *
 * @param diagnostics - The command's diagnostics.
 *
 * @example
 * ky.create({ hooks: createRequestHooks(this.diagnostics) });
 */
export const createRequestHooks = (diagnostics: Diagnostics) => {
  const attempts = new WeakMap<
    object,
    { sentAt: number; answeredAt?: number }
  >();

  const send = ({ options }: SentRequest) => {
    attempts.set(options, { sentAt: performance.now() });
  };

  return {
    beforeRequest: [send],
    afterResponse: [
      async ({
        request,
        options,
        response,
      }: SentRequest & { response: Response }) => {
        const attempt = attempts.get(options);
        const answeredAt = performance.now();
        const requestId = response.headers.get("x-request-id");
        const body = response.ok ? undefined : await response.text();
        const json = v.safeParse(jsonSchema, body);

        if (attempt !== undefined) {
          attempt.answeredAt = answeredAt;
        }

        diagnostics.debug("Got a response", {
          method: request.method,
          url: request.url,
          status: response.status,
          ...(attempt !== undefined && {
            durationMs: Math.round(answeredAt - attempt.sentAt),
          }),
          ...(requestId !== null && { requestId }),
          // A JSON body is logged parsed, so its secret keys are masked.
          ...(body !== undefined && {
            body: json.success ? json.output : body.slice(0, BODY_LIMIT),
          }),
        });
      },
    ],
    beforeRetry: [
      ({
        request,
        options,
        error,
        retryCount,
      }: SentRequest & { error: Error; retryCount: number }) => {
        const answeredAt = attempts.get(options)?.answeredAt;

        // ky runs this hook after its wait, which is unknown after a failure without a response.
        diagnostics.debug("Retrying a request", {
          method: request.method,
          url: request.url,
          attempt: retryCount,
          reason: error.message,
          ...(answeredAt !== undefined && {
            waitedMs: Math.round(performance.now() - answeredAt),
          }),
        });

        send({ request, options });
      },
    ],
  };
};
