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

/**
 * Masks the bearer tokens in a text.
 *
 * @param text - Any text that may reach the output.
 */
export const maskText = (text: string) => text.replaceAll(BEARER_TOKEN, MASK);

const recordSchema = v.record(v.string(), v.unknown());

// oxlint-disable-next-line anti-slop/no-unknown-parameters, anti-slop/no-unknown-returns -- Parsed JSON of any shape.
const maskJson: (item: unknown, keys: ReadonlySet<string>) => unknown = (
  item,
  keys
) => {
  if (v.is(v.string(), item)) {
    return maskText(item);
  }

  if (Array.isArray(item)) {
    return item.map((entry) => maskJson(entry, keys));
  }

  if (v.is(recordSchema, item)) {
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
 * Copies data as the `--json` document prints it, with the values of secret keys and bearer
 * tokens masked.
 *
 * @param data - The data to print, such as an error's details.
 * @param secretKeys - The plugin's own secret keys, besides {@link SECRET_KEYS}.
 */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- It takes data of any shape, as JSON.stringify does.
export const maskSecrets = (data: unknown, secretKeys: readonly string[]) =>
  maskJson(
    // Serialized first, so the masked copy holds exactly what the JSON document would print.
    v.parse(v.pipe(v.string(), v.parseJson()), JSON.stringify(data)),
    new Set([...SECRET_KEYS, ...secretKeys].map((key) => key.toLowerCase()))
  );
