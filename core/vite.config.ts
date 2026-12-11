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

import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    dts: true,
    entry: [
      "./source/index.ts",
      "./source/output/index.ts",
      "./source/process/index.ts",
      "./source/project/index.ts",
      "./source/testing/index.ts",
    ],
    failOnWarn: "ci-only",
    format: "esm",
    outDir: "./dist",
    platform: "node",
  },
  test: {
    dir: "./test",
    // oclif's colorize reads FORCE_COLOR once, when it loads. With it set, a test turns colors
    // off by removing it, or with NO_COLOR or AIO_DISABLE_THEME.
    env: { FORCE_COLOR: "1" },
  },
});
