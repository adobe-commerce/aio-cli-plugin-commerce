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

// Writes oclif.manifest.json for the package in the current directory, as
// `oclif manifest` does, or removes it. Each package's prepack writes it so a
// pack carries it, and postpack removes it, so a checkout never loads a stale one.

import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

import { Plugin, settings } from "@oclif/core";

const root = process.cwd();
const file = path.join(root, "oclif.manifest.json");

/** Builds the manifest from the package's commands and writes it into its folder. */
const write = async () => {
  // UPSTREAM: oclif 4.14 looks up each command's TypeScript source through the tsconfig when NODE_ENV is development or test; the tarball holds only dist.
  settings.enableAutoTranspile = false;

  const plugin = new Plugin({
    root,
    errorOnManifestCreate: true,
    ignoreManifest: true,
    respectNoCacheDefault: true,
    type: "core",
  });

  await plugin.load();

  writeFileSync(file, `${JSON.stringify(plugin.manifest, null, 2)}\n`);
};

const [action] = process.argv.slice(2);

if (action === "write") {
  await write();
} else if (action === "remove") {
  rmSync(file, { force: true });
} else {
  throw new Error("Usage: node scripts/manifest.ts write | remove");
}
