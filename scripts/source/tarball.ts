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

import { gunzipSync } from "node:zlib";

const blockSize = 512;

/** Reads a NUL-terminated text field of a tar header. */
const readField = (header: Buffer, start: number, length: number) => {
  const field = header.subarray(start, start + length);
  const end = field.indexOf(0);

  return field.toString("utf-8", 0, end === -1 ? length : end).trim();
};

/**
 * Reads the files of a gzipped tarball, such as one `pnpm pack` writes, by their path inside it
 * (`package/package.json`). It reads ustar headers only, which hold paths of up to 255 characters.
 */
export const readTarball = (gzipped: Buffer) => {
  const tar = gunzipSync(gzipped);
  const files = new Map<string, Buffer>();
  let offset = 0;

  while (offset + blockSize <= tar.length) {
    const header = tar.subarray(offset, offset + blockSize);
    const name = readField(header, 0, 100);

    if (name === "") {
      break;
    }

    const prefix = readField(header, 345, 155);
    const size = Number.parseInt(readField(header, 124, 12), 8);
    const start = offset + blockSize;

    files.set(
      prefix === "" ? name : `${prefix}/${name}`,
      tar.subarray(start, start + size)
    );
    offset = start + Math.ceil(size / blockSize) * blockSize;
  }

  return files;
};
