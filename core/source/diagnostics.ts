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

import { BEARER_TOKEN, MASK, SECRET_KEYS, SECRET_PAIR } from "#output/mask";

import type { ILogObj } from "tslog";
import type { OutputStream } from "#output/print";

// Above tslog's highest level (fatal, 6): tslog then skips every call before reading its arguments,
// which it would otherwise walk to mask them, getters included. Set with `setMinLevel`, because the
// `minLevel` setting warns on a level outside 0-6.
const SILENT = 7;

/** How much of an error response's body that isn't JSON a request line keeps. */
const BODY_LIMIT = 2000;

const jsonSchema = v.pipe(v.string(), v.parseJson());

/**
 * Creates the diagnostics logger: tslog on `stream`, only when `enabled`, with secrets masked.
 * It writes readable lines on a terminal and JSON lines otherwise. A command has its own
 * `diagnostics`; this one is for code that runs without a command, such as an oclif hook.
 *
 * @param options - `enabled` with `--verbose` or `DEBUG`, `stream` the command's stderr, and
 * `secretKeys` the plugin's own secret keys.
 */
export const createDiagnostics = (options: {
  enabled: boolean;
  stream: OutputStream;
  secretKeys?: readonly string[];
}) => {
  const logger = new Logger<ILogObj>({
    name: "aio-commerce",
    type: "hidden",
    stack: { capture: "off" },
    // One line per record, as on a JSON line.
    pretty: { inspectOptions: { breakLength: Number.POSITIVE_INFINITY } },
    mask: {
      caseInsensitive: true,
      keys: [...SECRET_KEYS, ...(options.secretKeys ?? [])],
      placeholder: MASK,
      // Bearer first, or the pair would mask only the word Bearer in `authorization: Bearer <token>`.
      regex: [BEARER_TOKEN, SECRET_PAIR],
    },
  });

  if (!options.enabled) {
    return logger.setMinLevel(SILENT);
  }

  logger.attachTransport({
    format: options.stream.isTTY === true ? "pretty" : "json",
    write: (_record, line) => {
      options.stream.write(`${line}\n`);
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
