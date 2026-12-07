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

import type { CommandError } from "@adobe/aio-cli-lib-commerce";
import * as v from "valibot";

// A JSON value, as an error's details hold. type-fest names it, but the plugin doesn't depend on it.
type JsonValue = NonNullable<CommandError["details"]>[string];

// JSON.parse returns only JSON values, so its output needs no further check.
const jsonTextSchema = v.pipe(
  v.string(),
  v.parseJson(),
  v.custom<JsonValue>(() => true)
);

const graphErrorsSchema = v.looseObject({
  errors: v.pipe(v.array(v.unknown()), v.minLength(1)),
});

const graphResponseSchema = v.union([
  v.looseObject({
    data: v.nullable(v.looseObject({})),
    errors: v.optional(v.array(v.unknown())),
  }),
  graphErrorsSchema,
]);

/**
 * Decode a response body as the server sent it, without masking anything.
 * The body is the parsed JSON, the text when it isn't JSON, or null when it is empty.
 *
 * @param text - The response body.
 */
export const parseResponse = (text: string) => {
  const parsed = v.safeParse(jsonTextSchema, text);
  const fallback = text === "" ? null : text;
  const body: JsonValue = parsed.success ? parsed.output : fallback;

  return {
    body,
    graphErrors: v.is(graphErrorsSchema, body),
    graphValid: v.is(graphResponseSchema, body),
  };
};
