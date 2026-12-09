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
      "plugins/aio-cli-plugin-commerce/bin/**",
      "plugins/aio-cli-plugin-commerce/CHANGELOG.md",
      "CODE_OF_CONDUCT.md",
      // Legacy packages, kept as they were before the rewrite.
      "plugins/legacy/**",
    ],
    sortImports: {
      ...ultracite.sortImports,
      groups: [
        "value-builtin",
        "value-external",
        ["value-internal", "value-subpath"],
        ["value-parent", "value-sibling", "value-index"],
        "type-builtin",
        { newlinesBetween: false },
        "type-external",
        { newlinesBetween: false },
        ["type-internal", "type-subpath"],
        { newlinesBetween: false },
        ["type-parent", "type-sibling", "type-index"],
        "unknown",
      ],
    },
  },
  lint: {
    env: core.env,
    extends: [core, vitest, antiSlop],
    ignorePatterns: [
      ...(core.ignorePatterns ?? []),
      // Legacy packages, kept as they were before the rewrite.
      "plugins/legacy/**",
    ],
    jsPlugins: [
      { name: "landmines", specifier: "@interfere/landmines" },
      {
        name: "source-header",
        specifier: "@aio-cli-plugin-commerce/tooling/lint/source-header",
      },
    ],
    rules: {
      "landmines/colocated-tests": "off",
      "landmines/declared-test-inputs": "error",
      "landmines/max-exports-per-module": "off",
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
      "landmines/padding-between-statements": "off",
      "landmines/strict-msw": "error",
      "landmines/test-dir-only-cross-functional": "off",
      "landmines/test-file-names": "error",
      // A cast carries its reason on its disable line; no separate SAFETY comment.
      "anti-slop/require-safety-comment-for-type-assertion": "off",
      // oclif wants a promise from `run` and from flag parsers, which often have nothing to await.
      "require-await": "off",
      // oxfmt orders the import statements, and this rule orders the names inside their braces.
      "sort-imports": [
        "error",
        { ignoreCase: true, ignoreDeclarationSort: true },
      ],
      "source-header/source-header": "error",
    },
    options: { typeAware: true, typeCheck: true },
    overrides: [
      {
        // The packages with an `imports` map import their own modules through it.
        files: [
          "core/{source,test}/**",
          "plugins/aio-cli-plugin-commerce-instance/{source,test}/**",
          "scripts/{source,test}/**",
          "tooling/{source,test}/**",
        ],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  regex: "^\\.\\.?/",
                  message:
                    "Import the package's own modules through its imports map, such as #lib/..., not a relative path.",
                },
              ],
            },
          ],
        },
      },
    ],
  },
});
