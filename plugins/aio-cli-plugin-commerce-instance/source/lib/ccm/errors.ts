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
import * as v from "valibot";

import type { HTTPError } from "ky";
import type { JsonValue } from "type-fest";

const SERVICE = "Commerce Cloud Manager";

const errorBodySchema = v.object({ error: v.object({ message: v.string() }) });

// Some CCM handlers answer with a plain-text message instead of the JSON error body.
const textMessageSchema = v.pipe(v.string(), v.trim(), v.nonEmpty());

const serviceMessage = ({ response, data }: HTTPError<JsonValue>) => {
  const body = v.safeParse(errorBodySchema, data);

  if (body.success) {
    return body.output.error.message;
  }

  const text = v.safeParse(textMessageSchema, data);

  const plain =
    response.headers.get("content-type")?.startsWith("text/plain") === true;

  return plain && text.success ? text.output : undefined;
};

const retryDelay = (value: string | null) => {
  const seconds = Number(value ?? Number.NaN);

  const delay = Number.isFinite(seconds)
    ? seconds * 1000
    : Date.parse(value ?? "") - Date.now();

  return Number.isFinite(delay) ? Math.max(0, delay) : undefined;
};

// CCM refuses a creation without credits with HTTP 400 and a message that contains this text.
const NO_CREDITS = "No credits available";

// What a status means for the person, by class. A 429 or a 5xx may pass later.
const classOf = (
  status: number,
  method: string,
  message: string | undefined
) => {
  if (status === 400 && message?.includes(NO_CREDITS) === true) {
    return {
      code: "no-credits",
      message:
        "Can't create the instance. The organization has no credits left for this product and environment.",
      next: [
        {
          label: "See the credits left",
          command: ["aio", "commerce", "instance", "create", "options"],
        },
      ],
    };
  }

  if (status === 401) {
    return {
      code: "ccm-unauthorized",
      message: `${SERVICE} didn't accept your login.`,
      next: [{ label: "Log in again", command: ["aio", "login"] }],
    };
  }

  // CCM's 403 doesn't say why it refused, so a missing permission is only a guess.
  if (status === 403 && method !== "GET") {
    const verb = method === "DELETE" ? "delete" : "create";

    return {
      code: "ccm-forbidden",
      message: `${SERVICE} refused to ${verb} the instance.`,
      possibleCauses: [
        `Does your account have permission to ${verb} instances in this organization?`,
      ],
      hint: "If it doesn't, ask an organization administrator for it.",
    };
  }

  if (status === 403) {
    return {
      code: "ccm-forbidden",
      message: `${SERVICE} refused the request. Your account has no access to it in this organization.`,
      hint: "Ask an organization administrator for access, or select another organization.",
      next: [
        {
          label: "Select another organization",
          command: ["aio", "console", "org", "select"],
        },
      ],
    };
  }

  if (status === 404) {
    return {
      code: "ccm-not-found",
      message: `${SERVICE} couldn't find the instance.`,
      exit: "not-found" as const,
      next: [
        {
          label: "List the instances you can use",
          command: ["aio", "commerce", "instance", "list"],
        },
      ],
    };
  }

  return status === 429 || status >= 500
    ? {
        code: "ccm-unavailable",
        message: `${SERVICE} is unavailable.`,
        hint: "Try again in a few minutes.",
      }
    : { code: "ccm-rejected", message: `${SERVICE} rejected the request.` };
};

const fromHttpError = (error: HTTPError<JsonValue>) => {
  const { request, response } = error;
  const { status } = response;
  const message = serviceMessage(error);

  return new CommandError(
    {
      ...classOf(status, request.method, message),
      rows: message === undefined ? undefined : [[SERVICE, message]],
      details: {
        status,
        service: { name: SERVICE, code: String(status), message },
      },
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
 * Turns a failed Commerce Cloud Manager call into the error the command reports. A read that may pass later, after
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
        message: `${SERVICE} returned an unexpected response.`,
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
      message: `Couldn't reach ${SERVICE}.`,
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
 * ky retries a read, so it names Commerce Cloud Manager instead of the request's URL. It passes
 * on any other error.
 *
 * @param error - What ky or the command threw.
 */
export const mapKyError = (error: Error) =>
  isKyError(error) ? toCommerceCloudManagerError(error) : undefined;
