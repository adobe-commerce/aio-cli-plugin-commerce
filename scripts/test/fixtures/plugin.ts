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

import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/**
 * Creates, in a temporary folder, a plugin with the command `hello`. It lists the plugin `other`
 * in `oclif.plugins`, which isn't installed, as the facade lists plugins from npm. The path is real,
 * as `process.cwd()` is when a package manager runs prepack: oclif finds commands by it.
 */
export const createPlugin = () => {
  const root = realpathSync(
    mkdtempSync(path.join(tmpdir(), "plugin-pack-test-"))
  );

  mkdirSync(path.join(root, "commands"));

  writeFileSync(
    path.join(root, "package.json"),
    `${JSON.stringify(
      {
        name: "plugin",
        version: "1.0.0",
        type: "module",
        oclif: { commands: "./commands", plugins: ["other"] },
      },
      null,
      2
    )}\n`
  );

  writeFileSync(
    path.join(root, "commands", "hello.js"),
    ["export default class Command {", "  static async run() {}", "}"].join(
      "\n"
    )
  );

  return root;
};
