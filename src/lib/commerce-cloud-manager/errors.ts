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

import {
  HTTPError,
  NetworkError,
  SchemaValidationError,
  TimeoutError,
} from "ky";
import { is, object, optional, safeParse, string } from "valibot";

import { CommandError } from "#source/lib/cli/error";
import { parseResponse } from "#source/lib/http/response";

const serviceErrorSchema = object({
  code: optional(string()),
  hint: optional(string()),
});

const retryDelay = (value: string | null) => {
  const seconds = Number(value ?? Number.NaN);

  const delay = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(value ?? "") - Date.now();

  return Number.isFinite(delay) ? Math.max(0, delay) : undefined;
};

const fromHttpError = (error: HTTPError) => {
  const { request, response, data } = error;
  const authorization = request.headers.get("authorization") ?? "";

  let text = "";

  if (is(string(), data)) {
    text = data;
  } else if (data !== undefined) {
    text = JSON.stringify(data);
  }

  const { body: details } = parseResponse(text, [
    authorization,
    authorization.replace(/^Bearer\s+/iu, ""),
    request.headers.get("x-api-key") ?? "",
  ]);

  const service = safeParse(serviceErrorSchema, details);
  const code = service.success ? service.output.code : undefined;
  const hint = service.success ? service.output.hint : undefined;
  const read = request.method === "GET";

  return new CommandError(
    code ?? `CCM_${response.status}`,
    `CCM rejected the request (HTTP ${response.status}).`,
    hint ??
      (response.status === 403
        ? "Verify organization permissions, manager role and enabled capabilities."
        : "Verify your aio login, selected organization and target instance."),
    response.status === 404 ? 3 : 1,
    { status: response.status, body: details },
    {
      serviceCode: code !== undefined,
      status: response.status,
      retryable: read && (response.status === 429 || response.status >= 500),
      retryAfterMs: retryDelay(response.headers.get("retry-after")),
    }
  );
};

const describeIssue = (issue: SchemaValidationError["issues"][number]) => ({
  path: (issue.path ?? [])
    .map((segment) => String(segment instanceof Object ? segment.key : segment))
    .join("."),
  message: issue.message,
});

/** Map a CCM transport failure to a sanitized CLI error; only reads are retryable. */
export const toCommerceCloudManagerError = (error: Error) => {
  if (error instanceof CommandError) {
    return error;
  }

  if (error instanceof HTTPError) {
    return fromHttpError(error);
  }

  if (error instanceof SchemaValidationError || error instanceof SyntaxError) {
    return new CommandError(
      "INVALID_CCM_RESPONSE",
      "CCM returned an unexpected response.",
      "Retry the read operation or contact Commerce support.",
      1,
      error instanceof SchemaValidationError
        ? { issues: error.issues.map(describeIssue) }
        : undefined
    );
  }

  return new CommandError(
    "CCM_UNREACHABLE",
    "The CCM request did not complete.",
    "Check connectivity. Do not retry a mutation until its result is reconciled.",
    1,
    undefined,
    {
      retryable:
        (error instanceof NetworkError || error instanceof TimeoutError) &&
        error.request.method === "GET",
    }
  );
};
