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

import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";

import { unpackTar } from "modern-tar";

/**
 * Reads the files of a gzipped tarball, such as one `pnpm pack` writes, as text by their path
 * inside it (`package/package.json`).
 *
 * @param tarball - The tarball's path.
 */
export const readTarball = async (tarball: string) => {
  const entries = await unpackTar(gunzipSync(await readFile(tarball)));
  const decoder = new TextDecoder();

  return new Map(
    entries.map(({ header, data }) => [header.name, decoder.decode(data)])
  );
};
