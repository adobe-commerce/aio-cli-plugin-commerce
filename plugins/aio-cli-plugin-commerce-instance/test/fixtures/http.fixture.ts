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

import { isDeepStrictEqual } from "node:util";

import { http, HttpResponse } from "msw";
import {
  array,
  boolean,
  nullable,
  number,
  object,
  optional,
  parse,
  picklist,
  record,
  string,
} from "valibot";

import type { InferOutput } from "valibot";

const routeSchema = object({
  method: picklist(["get", "post", "put", "patch", "delete", "head"]),
  url: string(),
  requestHeaders: optional(record(string(), nullable(string()))),
  requestSearch: optional(record(string(), string())),
  requestBody: optional(string()),
  responses: array(
    object({
      status: optional(number(), 200),
      text: optional(string()),
      headers: optional(record(string(), string())),
      networkError: optional(boolean()),
    })
  ),
});

export type FixtureRoute = InferOutput<typeof routeSchema>;

/** Strict per-URL external responses for actual-command tests. */
export const fixtureHandlers = () => {
  const raw: unknown = JSON.parse(process.env.TEST_ROUTES ?? "[]");

  return parse(array(routeSchema), raw).map((route) => {
    let index = 0;

    return http[route.method](route.url, async ({ request }) => {
      const response =
        route.responses[Math.min(index, route.responses.length - 1)];

      index += 1;

      if (response === undefined) {
        throw new Error("A fixture route must contain a response");
      }

      const wrongHeaders = Object.entries(route.requestHeaders ?? {}).some(
        ([key, value]) => request.headers.get(key) !== value
      );

      const wrongSearch = Object.entries(route.requestSearch ?? {}).some(
        ([key, value]) => new URL(request.url).searchParams.get(key) !== value
      );

      const wrongBody =
        route.requestBody !== undefined &&
        !isDeepStrictEqual(
          JSON.parse(await request.text()),
          JSON.parse(route.requestBody)
        );

      if (wrongHeaders || wrongBody || wrongSearch) {
        return new HttpResponse(
          "The external request did not match the fixture.",
          { status: 400 }
        );
      }

      if (response.networkError === true) {
        return HttpResponse.error();
      }

      return new HttpResponse(response.text, {
        status: response.status,
        headers: response.headers,
      });
    });
  });
};
