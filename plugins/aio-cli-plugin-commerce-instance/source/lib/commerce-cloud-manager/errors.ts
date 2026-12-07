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

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import {
  isHTTPError,
  isKyError,
  NetworkError,
  SchemaValidationError,
  TimeoutError,
} from "ky";
import type { HTTPError } from "ky";
import type { JsonValue } from "type-fest";
import * as v from "valibot";

const SERVICE = "Commerce Cloud Manager";

const serviceErrorSchema = v.object({
  code: v.optional(v.string()),
  message: v.optional(v.string()),
  hint: v.optional(v.string()),
});

const retryDelay = (value: string | null) => {
  const seconds = Number(value ?? Number.NaN);

  const delay = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(value ?? "") - Date.now();

  return Number.isFinite(delay) ? Math.max(0, delay) : undefined;
};

const fromHttpError = (error: HTTPError<JsonValue>) => {
  const { request, response, data } = error;
  const parsed = v.safeParse(serviceErrorSchema, data);
  const service = parsed.success ? parsed.output : {};
  const { status } = response;
  // The service's own code, else the HTTP status.
  const code = service.code ?? String(status);
  const message = service.message ?? service.hint;

  return new CommandError(
    {
      code: `ccm-${status}`,
      message: `CCM rejected the request (HTTP ${status}).`,
      hint:
        status === 403
          ? "Check the organization's permissions, your role and the enabled capabilities."
          : "Check your aio login, the selected organization and the instance.",
      exit: status === 404 ? "not-found" : "failed",
      details: { service: { name: SERVICE, code, message }, body: data },
      // A mutation is never replayed, so only a read may be retried.
      retryable: request.method === "GET" && (status === 429 || status >= 500),
      retryAfterMs: retryDelay(response.headers.get("retry-after")),
    },
    { cause: error }
  );
};

const describeIssue = (issue: SchemaValidationError["issues"][number]) => ({
  path: (issue.path ?? [])
    .map((segment) => String(segment instanceof Object ? segment.key : segment))
    .join("."),
  message: issue.message,
});

/**
 * Turns a failed CCM call into the error the command reports. A read that may pass later, after
 * HTTP 429, a 5xx or a network failure, is retryable; a mutation never is.
 *
 * @param error - What the HTTP client threw.
 */
export const toCommerceCloudManagerError = (error: Error) => {
  if (error instanceof CommandError) {
    return error;
  }

  // ky parses a JSON body with JSON.parse and keeps any other body as text.
  if (isHTTPError<JsonValue>(error)) {
    return fromHttpError(error);
  }

  if (error instanceof SchemaValidationError || error instanceof SyntaxError) {
    return new CommandError(
      {
        code: "invalid-ccm-response",
        message: "CCM returned an unexpected response.",
        hint: "Run the command again, or contact Commerce support if it keeps failing.",
        details:
          error instanceof SchemaValidationError
            ? { issues: error.issues.map(describeIssue) }
            : undefined,
      },
      { cause: error }
    );
  }

  return new CommandError(
    {
      code: "ccm-unreachable",
      message: "The CCM request did not complete.",
      hint: "Check your connection. Before you run a create or delete again, check whether the first one went through.",
      details: { service: { name: SERVICE } },
      retryable:
        (error instanceof NetworkError || error instanceof TimeoutError) &&
        error.request.method === "GET",
    },
    { cause: error }
  );
};

/**
 * Maps an error of ky that the CCM client has not mapped yet, such as the one a follow shows when
 * ky retries a read, so it names CCM and the HTTP status instead of the request's URL. It passes
 * on any other error.
 *
 * @param error - What ky or the command threw.
 */
export const mapKyError = (error: Error) =>
  isKyError(error) ? toCommerceCloudManagerError(error) : undefined;
