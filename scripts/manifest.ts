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

// Writes oclif.manifest.json, as `oclif manifest` does, into this package and
// into the legacy plugins it bundles, or removes them. prepack writes them so a
// pack carries them, and postpack removes them, so a checkout never loads a
// stale one. Without a manifest, oclif imports every command of a plugin on
// each run to list them.

import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

import { Plugin, settings } from "@oclif/core";

const root = path.resolve(import.meta.dirname, "..");

const plugins = [
  root,
  path.join(root, "packages", "aio-cli-plugin-commerce-extensibility"),
  path.join(root, "packages", "aio-cli-plugin-commerce-storefront"),
];

/** Builds a plugin's manifest from its commands and writes it into its folder. */
const write = async (pluginRoot: string) => {
  // UPSTREAM: oclif 4.14 looks up each command's TypeScript source through the tsconfig when NODE_ENV is development or test; the tarball holds only dist.
  settings.enableAutoTranspile = false;

  const plugin = new Plugin({
    root: pluginRoot,
    errorOnManifestCreate: true,
    ignoreManifest: true,
    respectNoCacheDefault: true,
    type: "core",
  });

  await plugin.load();

  writeFileSync(
    path.join(pluginRoot, "oclif.manifest.json"),
    `${JSON.stringify(plugin.manifest, null, 2)}\n`
  );
};

const [action] = process.argv.slice(2);

if (action === "write") {
  await Promise.all(plugins.map(write));
} else if (action === "remove") {
  for (const pluginRoot of plugins) {
    rmSync(path.join(pluginRoot, "oclif.manifest.json"), { force: true });
  }
} else {
  throw new Error("Usage: node scripts/manifest.ts write | remove");
}
