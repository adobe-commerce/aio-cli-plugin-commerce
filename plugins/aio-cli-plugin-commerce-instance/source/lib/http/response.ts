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

import { jsonSchema } from "@adobe/aio-cli-lib-commerce/json";
import * as v from "valibot";

const objectSchema = v.record(v.string(), jsonSchema);

const graphErrorsSchema = v.looseObject({
  errors: v.pipe(v.array(v.unknown()), v.minLength(1)),
});

const graphResponseSchema = v.union([
  v.looseObject({
    data: v.nullable(objectSchema),
    errors: v.optional(v.array(v.unknown())),
  }),
  graphErrorsSchema,
]);

/**
 * Decode a response body as the server sent it, without masking anything.
 * The body is the parsed JSON, the text when it isn't JSON, or null when it is empty.
 */
export const parseResponse = (text: string) => {
  const parsed = v.safeParse(
    v.pipe(v.string(), v.parseJson(), jsonSchema),
    text
  );

  const fallback = text === "" ? null : text;

  const body = parsed.success ? parsed.output : fallback;

  return {
    body,
    graphErrors: v.is(graphErrorsSchema, body),
    graphValid: v.is(graphResponseSchema, body),
  };
};
