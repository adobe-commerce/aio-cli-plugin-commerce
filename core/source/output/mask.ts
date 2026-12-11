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

import type { Jsonifiable, JsonValue } from "type-fest";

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

/** The value of a secret key in any text, as `key=value` or `key: value`, such as in an error body. */
export const SECRET_PAIR = new RegExp(
  `(?<=\\b(?:${SECRET_KEYS.join("|")})["']?\\s*[=:]\\s*["']?)[^\\s"'&,;]+`,
  "giu"
);

/** What a masked value prints as. */
export const MASK = "[redacted]";

/**
 * Masks the bearer tokens in a text.
 *
 * @param text - Any text that may reach the output.
 */
export const maskText = (text: string) => text.replaceAll(BEARER_TOKEN, MASK);

/**
 * Copies data as the `--json` document prints it, with the values of secret keys and bearer
 * tokens masked.
 *
 * @param data - The data to print, such as an error's details.
 * @param secretKeys - The plugin's own secret keys, besides {@link SECRET_KEYS}.
 */
export const maskSecrets = (
  data: Jsonifiable,
  secretKeys: readonly string[]
) => {
  const keys = new Set(
    [...SECRET_KEYS, ...secretKeys].map((key) => key.toLowerCase())
  );

  const json = JSON.stringify(data, (key, value: JsonValue | undefined) =>
    keys.has(key.toLowerCase()) ? MASK : value
  );

  const masked: unknown = JSON.parse(maskText(json));

  return masked;
};
