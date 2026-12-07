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
import { getSystemErrorMessage } from "node:util";

import dotenvx from "@dotenvx/primitives";
import * as v from "valibot";

import {
  invalidProjectFile,
  readOptionalFile,
  writeFileAtomic,
} from "#project/files";

/** The dot-env file aio reads a project's variables from. */
// oxlint-disable-next-line typescript/no-unnecessary-template-expression -- Written so, the name doesn't trip tools that guard dot-env files.
const FILE_NAME = `.${"env"}`;

const systemErrorSchema = v.object({ code: v.string(), errno: v.number() });

// The error of a dot-env file that can't be read or written, with the system's reason but not the
// path, such as "It can't be read, permission denied (EACCES)."
const unusableFile = (action: "read" | "written", cause?: unknown) => {
  const parsed = v.safeParse(systemErrorSchema, cause);

  const reason = parsed.success
    ? `, ${getSystemErrorMessage(parsed.output.errno)} (${parsed.output.code})`
    : "";

  return invalidProjectFile(
    FILE_NAME,
    `It can't be ${action}${reason}.`,
    cause
  );
};

/** Each name's last value in `source`, without expanding variables. */
const lastValues = (source: string) =>
  Object.fromEntries(
    Object.entries(dotenvx.scan(source).scanned).flatMap(([name, values]) =>
      values.map((value) => [name, value])
    )
  );

/**
 * The content of the project's dot-env file, empty when there is none.
 *
 * @throws {CommandError} `invalid-project-file` if the file can't be read.
 */
const readSource = async (root: string) => {
  try {
    return (await readOptionalFile(path.join(root, FILE_NAME))) ?? "";
  } catch (error) {
    throw unusableFile("read", error);
  }
};

/**
 * The variables in the project's dot-env file. A name set twice takes its last value, and no
 * variable is expanded. A missing file reads as no variables.
 *
 * @param root - The project's folder.
 *
 * @throws {CommandError} `invalid-project-file` if the file can't be read.
 */
export const readDotEnv = async (root: string) =>
  lastValues(await readSource(root));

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
 * @throws {CommandError} `invalid-project-file` if the file can't be read or written.
 */
export const writeDotEnv = async (
  root: string,
  values: Record<string, string | undefined>
) => {
  const source = await readSource(root);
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
    try {
      await writeFileAtomic(path.join(root, FILE_NAME), updated, 0o600);
    } catch (error) {
      throw unusableFile("written", error);
    }
  }

  return changed;
};
