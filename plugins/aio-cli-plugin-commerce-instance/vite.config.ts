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
    // Inlining a package from node_modules fails the build, such as a peer of core the plugin doesn't
    // declare. Core itself is a workspace link, outside node_modules.
    deps: { onlyBundle: [] },
    dts: false,
    // oclif takes a command's id from its path under dist/commands, and a folder's `index` is the folder's command.
    entry: { "commands/commerce/instance/*": "./source/commands/**/index.ts" },
    failOnWarn: "ci-only",
    format: "esm",
    outDir: "./dist",
    platform: "node",
    treeshake: true,
  },
  test: {
    dir: "./test",
    setupFiles: ["./test/fixtures/setup.test-utils.ts"],
  },
});
