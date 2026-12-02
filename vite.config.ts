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

import ultracite from "ultracite/oxfmt";
import antiSlop from "ultracite/oxlint/anti-slop";
import core from "ultracite/oxlint/core";
import vitest from "ultracite/oxlint/vitest";
import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    ...ultracite,
    ignorePatterns: [
      ...(ultracite.ignorePatterns ?? []),
      "bin/**",
      "CHANGELOG.md",
      "CODE_OF_CONDUCT.md",
      // Legacy storefront and extensibility code, kept as it was before the rewrite.
      "src/**/*.js",
      "src/lib/extensibility/*.json",
      "test/**/*.js",
    ],
  },
  lint: {
    env: core.env,
    extends: [core, vitest, antiSlop],
    ignorePatterns: [
      ...(core.ignorePatterns ?? []),
      // Legacy storefront and extensibility code, kept as it was before the rewrite.
      "src/**/*.js",
      "test/**/*.js",
    ],
    jsPlugins: [
      { name: "landmines", specifier: "@interfere/landmines" },
      { name: "source-header", specifier: "./tooling/lint/source-header.ts" },
    ],
    rules: {
      "landmines/colocated-tests": "off",
      "landmines/declared-test-inputs": "error",
      "landmines/max-exports-per-module": "error",
      "landmines/max-file-lines": "error",
      "landmines/max-files-per-directory": "error",
      "landmines/no-cold-import-in-test": "error",
      "landmines/no-cold-start-in-test": "error",
      "landmines/no-comments": "off",
      "landmines/no-conditional-expect": "error",
      "landmines/no-elapsed-time-bound": "error",
      "landmines/no-explicit-return-types": "error",
      "landmines/no-fixed-sleep": "error",
      "landmines/no-flake-masking": "error",
      "landmines/no-github-scripts": "error",
      "landmines/no-imported-mutation": "error",
      "landmines/no-inline-hex-encoding": "error",
      "landmines/no-parameter-branch": "error",
      "landmines/no-prefix-cluster": "error",
      "landmines/no-project-max-workers": "error",
      "landmines/no-scripts-directory": "off",
      "landmines/no-shared-signal": "error",
      "landmines/no-silent-catch": "error",
      "landmines/no-test-doubles": "error",
      "landmines/no-unsignaled-poll": "error",
      "landmines/package-exports": "error",
      "landmines/package-scripts": "off",
      "landmines/padding-between-statements": "error",
      "landmines/strict-msw": "error",
      "landmines/test-dir-only-cross-functional": "off",
      "landmines/test-file-names": "error",
      "source-header/source-header": "error",
    },
    options: { typeAware: true, typeCheck: true },
  },
  pack: {
    dts: false,
    entry: ["./src/commands/**/*.ts", "./src/commands/**/*.js"],
    failOnWarn: "ci-only",
    format: "esm",
    outDir: "./dist",
    platform: "node",
    root: "./src",
    treeshake: true,
    unbundle: true,
  },
  test: {
    setupFiles: ["./test/fixtures/setup.test-utils.ts"],
  },
});
