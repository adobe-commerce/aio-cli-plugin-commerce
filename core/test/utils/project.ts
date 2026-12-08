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

import {
  mkdir,
  mkdtemp,
  realpath,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { onTestFinished } from "vite-plus/test";

/**
 * Creates a project in a new temp folder with `files`, by path relative to it, and removes it when
 * the test finishes. The path has no symbolic links, so it matches what a child process reports.
 *
 * @param files - The content of each file.
 */
export const makeProject = async (files: Record<string, string> = {}) => {
  const root = await realpath(
    await mkdtemp(path.join(tmpdir(), "aio-commerce-project-"))
  );

  onTestFinished(async () => {
    await rm(root, { recursive: true, force: true });
  });

  await Promise.all(
    Object.entries(files).map(async ([file, content]) => {
      await mkdir(path.dirname(path.join(root, file)), { recursive: true });

      await writeFile(path.join(root, file), content);
    })
  );

  return root;
};

/**
 * The permission bits of a file in octal, such as `600`.
 *
 * @param file - The file.
 */
export const modeOf = async (file: string) => {
  const { mode } = await stat(file);

  return mode.toString(8).slice(-3);
};
