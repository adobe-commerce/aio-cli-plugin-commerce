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

import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

interface FixturePlugin {
  root: string;
  name: string;
  command: string;
  bundles?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

const writePlugin = (plugin: FixturePlugin) => {
  mkdirSync(path.join(plugin.root, "commands"), { recursive: true });

  writeFileSync(
    path.join(plugin.root, "package.json"),
    `${JSON.stringify(
      {
        name: plugin.name,
        version: "1.0.0",
        type: "module",
        dependencies:
          plugin.bundles === undefined
            ? plugin.dependencies
            : { [plugin.bundles]: "workspace:*" },
        devDependencies: plugin.devDependencies,
        bundledDependencies:
          plugin.bundles === undefined ? undefined : [plugin.bundles],
        oclif: {
          commands: "./commands",
          plugins: plugin.bundles === undefined ? [] : [plugin.bundles],
        },
      },
      null,
      2
    )}\n`
  );

  writeFileSync(
    path.join(plugin.root, "commands", `${plugin.command}.js`),
    ["export default class Command {", "  static async run() {}", "}"].join(
      "\n"
    )
  );
};

/**
 * Creates, in a temporary folder, a pnpm workspace whose root package bundles the plugin `bundled`,
 * linked into node_modules as pnpm links a workspace package. Its catalog has `ky`.
 */
export const createWorkspace = (
  bundled: Pick<FixturePlugin, "dependencies" | "devDependencies"> = {}
) => {
  const root = mkdtempSync(path.join(tmpdir(), "plugin-pack-test-"));
  const bundledRoot = path.join(root, "node_modules", "bundled");

  writeFileSync(
    path.join(root, "pnpm-workspace.yaml"),
    ["packages:", "  - packages/*", "catalog:", "  ky: ^2.2.0"].join("\n")
  );

  writePlugin({ root, name: "facade", command: "hello", bundles: "bundled" });

  writePlugin({
    root: path.join(root, "packages", "bundled"),
    name: "bundled",
    command: "bye",
    ...bundled,
  });

  mkdirSync(path.join(root, "node_modules"));

  symlinkSync(path.join("..", "packages", "bundled"), bundledRoot);

  return { root, bundledRoot };
};
