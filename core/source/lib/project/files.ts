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

import { randomUUID } from "node:crypto";
import {
  chmod,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";

import * as v from "valibot";

import { CommandError } from "#lib/errors";

/** The permission bits of a file mode, without the file type. */
const PERMISSIONS = 0o1000;

/**
 * Reads a text file, or `undefined` when it doesn't exist.
 *
 * @param file - The file.
 */
export const readOptionalFile = async (file: string) => {
  try {
    return await readFile(file, "utf-8");
  } catch (error) {
    if (v.is(v.object({ code: v.literal("ENOENT") }), error)) {
      // oxlint-disable-next-line unicorn/no-useless-undefined -- consistent-return needs a value here.
      return undefined;
    }

    throw error;
  }
};

/**
 * Writes a file through a temp file in its folder and a rename, so no reader sees half of it. An
 * existing file keeps its mode unless `mode` is given; a new one gets `mode` or the umask default.
 * A symbolic link stays one: the file it points to is written.
 *
 * @param file - The file, whose folder exists.
 * @param content - Its new content.
 * @param mode - The mode the file ends with, such as `0o600`.
 */
export const writeFileAtomic = async (
  file: string,
  content: string,
  mode?: number
) => {
  const target = await realpath(file).catch(() => file);

  const temp = path.join(
    path.dirname(target),
    `.${path.basename(target)}.${randomUUID()}.tmp`
  );

  const existing = await stat(target).catch(() => null);

  const finalMode = mode ?? existing?.mode;

  try {
    // Created with the final mode when there is one, so the content is never readable by others.
    await writeFile(temp, content, {
      mode: (finalMode ?? 0o666) % PERMISSIONS,
    });

    if (finalMode !== undefined) {
      // The umask may have removed bits of an existing file's mode.
      await chmod(temp, finalMode % PERMISSIONS);
    }

    await rename(temp, target);
  } finally {
    await rm(temp, { force: true });
  }
};

/**
 * The error of a project file a command can't read or change.
 *
 * @param file - The file, relative to the project root.
 * @param reason - What is wrong with it.
 * @param cause - The error that showed it.
 */
export const invalidProjectFile = (
  file: string,
  reason: string,
  cause?: unknown
) =>
  new CommandError(
    {
      code: "invalid-project-file",
      message: `${file} is invalid. ${reason}`,
      hint: `Fix ${file}, then run the command again.`,
      details: { path: file },
    },
    { cause }
  );
