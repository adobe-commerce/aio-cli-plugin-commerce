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

import * as v from "valibot";

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

const jsonSchema: v.GenericSchema<Json> = v.lazy(() =>
  v.union([
    v.string(),
    v.number(),
    v.boolean(),
    v.null(),
    v.array(jsonSchema),
    v.record(v.string(), jsonSchema),
  ])
);

const arraySchema = v.array(jsonSchema);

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

const sensitiveKey = /authorization|api.?key|token|password|secret|cookie/iu;

const sanitize: (value: Json, secrets: string[]) => Json = (value, secrets) => {
  if (v.is(v.string(), value)) {
    let result = value;

    for (const secret of secrets) {
      if (secret !== "") {
        result = result.replaceAll(secret, "[redacted]");
      }
    }

    return result;
  }

  if (v.is(arraySchema, value)) {
    return value.map((item) => sanitize(item, secrets));
  }

  if (v.is(objectSchema, value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        sensitiveKey.test(key) ? "[redacted]" : sanitize(item, secrets),
      ])
    );
  }

  return value;
};

/** Decode a response while redacting sensitive keys and known credentials. */
export const parseResponse = (text: string, secrets: string[]) => {
  const parsed = v.safeParse(
    v.pipe(v.string(), v.parseJson(), jsonSchema),
    text
  );

  const fallback = text === "" ? null : text;

  const body = parsed.success ? parsed.output : fallback;

  return {
    body: sanitize(body, secrets),
    graphErrors: v.is(graphErrorsSchema, body),
    graphValid: v.is(graphResponseSchema, body),
  };
};
