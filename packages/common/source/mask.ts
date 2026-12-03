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

import { jsonSchema } from "#json";
import type { Json } from "#json";

/** The keys whose values never reach the output, in any letter case. */
export const SECRET_KEYS = [
  "accessToken",
  "access_token",
  "apiKey",
  "authorization",
  "clientSecret",
  "clientSecrets",
  "client_secret",
  "cookie",
  "password",
  "refreshToken",
  "refresh_token",
  "secret",
  "token",
  "x-api-key",
];

/** A bearer token inside any text, such as a header copied into an error message. */
export const BEARER_TOKEN = /Bearer\s+[^\s"\\]+/giu;

/** What a masked value prints as. */
export const MASK = "[redacted]";

/** A value a command may print: what JSON holds, and `undefined`, which printing leaves out. */
type Printable =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly Printable[]
  | { readonly [key: string]: Printable };

/** Data a command prints, such as an error's details. */
export interface Data {
  readonly [key: string]: Printable;
}

/**
 * Masks the bearer tokens in a text.
 *
 * @param text - Any text that may reach the output.
 */
export const maskText = (text: string) => text.replaceAll(BEARER_TOKEN, MASK);

const maskJson: (item: Json, keys: ReadonlySet<string>) => Json = (
  item,
  keys
) => {
  if (v.is(v.string(), item)) {
    return maskText(item);
  }

  if (v.is(v.array(jsonSchema), item)) {
    return item.map((entry) => maskJson(entry, keys));
  }

  if (v.is(v.record(v.string(), jsonSchema), item)) {
    return Object.fromEntries(
      Object.entries(item).map(([key, entry]) => [
        key,
        keys.has(key.toLowerCase()) ? MASK : maskJson(entry, keys),
      ])
    );
  }

  return item;
};

/**
 * Copies data as JSON, as the `--json` document prints it, with the values of secret keys and
 * bearer tokens masked.
 *
 * @param data - The data to print, such as an error's details.
 * @param secretKeys - The plugin's own secret keys, besides {@link SECRET_KEYS}.
 */
export const maskSecrets = (data: Data, secretKeys: readonly string[] = []) => {
  // Serialized first, so the masked copy holds exactly what the JSON document would print.
  const printed = JSON.stringify(data);

  return maskJson(
    v.parse(jsonSchema, JSON.parse(printed)),
    new Set([...SECRET_KEYS, ...secretKeys].map((key) => key.toLowerCase()))
  );
};
