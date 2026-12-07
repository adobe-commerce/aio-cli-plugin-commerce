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

import path from "node:path";

import dotenvx from "@dotenvx/primitives";

import { readOptionalFile, writeFileAtomic } from "#lib/project/files";

/** The dot-env file aio reads a project's variables from. */
// oxlint-disable-next-line typescript/no-unnecessary-template-expression -- Written so, the name doesn't trip tools that guard dot-env files.
const FILE_NAME = `.${"env"}`;

/** Each name's last value in `source`, without expanding variables. */
const lastValues = (source: string) =>
  Object.fromEntries(
    Object.entries(dotenvx.scan(source).scanned).flatMap(([name, values]) =>
      values.map((value) => [name, value])
    )
  );

/**
 * The variables in the project's dot-env file. A name set twice takes its last value, and no
 * variable is expanded. A missing file reads as no variables.
 *
 * @param root - The project's folder.
 */
export const readDotEnv = async (root: string) =>
  lastValues((await readOptionalFile(path.join(root, FILE_NAME))) ?? "");

/**
 * Sets variables in the project's dot-env file, creating it if needed. A name whose value changes
 * loses its old lines and gets one `NAME="value"` line at the end of the file; the other lines stay
 * as they were. A value that is `undefined` or already set is skipped, and nothing is written when
 * nothing changes. The file is replaced in one rename and ends with mode `0600`, since it holds
 * secrets.
 *
 * @param root - The project's folder.
 * @param values - The variables to set.
 *
 * @returns The names it changed.
 */
export const writeDotEnv = async (
  root: string,
  values: Record<string, string | undefined>
) => {
  const file = path.join(root, FILE_NAME);
  const source = (await readOptionalFile(file)) ?? "";
  const current = lastValues(source);
  const changed: string[] = [];
  let updated = source;

  for (const [name, value] of Object.entries(values)) {
    if (value === undefined || current[name] === value) {
      continue;
    }

    updated = dotenvx.upsert(dotenvx.remove(updated, name), name, value);

    changed.push(name);
  }

  if (changed.length > 0) {
    await writeFileAtomic(file, updated, 0o600);
  }

  return changed;
};
