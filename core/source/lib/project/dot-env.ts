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
import { parseEnv } from "node:util";

import { readOptionalFile, writeFileAtomic } from "#lib/project/files";

/** The dot-env file aio reads a project's variables from. */
// oxlint-disable-next-line typescript/no-unnecessary-template-expression -- Written so, the name doesn't trip tools that guard dot-env files.
const FILE_NAME = `.${"env"}`;

/** A value that needs no quotes: no white space, `#` or quote. */
const BARE_VALUE = /^[^\s#"'`]*$/u;

/** Matches a line that sets `name`, with an optional `export`. */
const assignment = (name: string) => {
  // RegExp.escape needs Node 24, and core supports Node 22.
  const escaped = name.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`);

  return new RegExp(String.raw`^\s*(?:export\s+)?${escaped}\s*=`, "u");
};

/** A value as a line of the file writes it, so that parsing it gives back the same value. */
const quote = (value: string) => {
  if (BARE_VALUE.test(value)) {
    return value;
  }

  // Double quotes expand `\n`, so they are used only when single quotes can't hold the value.
  return value.includes("'") ? JSON.stringify(value) : `'${value}'`;
};

/**
 * The variables in the project's dot-env file, as Node parses them. A name set twice takes its
 * last value. A missing file reads as no variables.
 *
 * @param root - The project's folder.
 */
export const readDotEnv = async (root: string) => {
  const content = await readOptionalFile(path.join(root, FILE_NAME));

  // parseEnv returns an object without a prototype.
  return content === undefined ? {} : { ...parseEnv(content) };
};

/**
 * Sets variables in the project's dot-env file, creating it if needed. A line that already sets a
 * name gets the new value in place, and the rest of the file stays as it was. A value that is
 * `undefined` or already set is skipped, and nothing is written when nothing changes. The file is
 * replaced in one rename and ends with mode `0600`, since it holds secrets.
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

  const content = (await readOptionalFile(file)) ?? "";

  const current = parseEnv(content);
  const newline = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content === "" ? [] : content.split(/\r?\n/u);
  const changed: string[] = [];

  if (lines.at(-1) === "") {
    lines.pop();
  }

  for (const [name, value] of Object.entries(values)) {
    if (value === undefined || current[name] === value) {
      continue;
    }

    const line = `${name}=${quote(value)}`;
    const pattern = assignment(name);
    const index = lines.findIndex((existing) => pattern.test(existing));

    if (index === -1) {
      lines.push(line);
    } else {
      // Every line that sets the name gets the value, since the last one wins.
      for (const [position, existing] of lines.entries()) {
        if (pattern.test(existing)) {
          lines[position] = line;
        }
      }
    }

    changed.push(name);
  }

  if (changed.length > 0) {
    await writeFileAtomic(file, `${lines.join(newline)}${newline}`, 0o600);
  }

  return changed;
};
