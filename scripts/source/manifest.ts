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

import { realpathSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { Config, Plugin, settings } from "@oclif/core";

const manifestFile = "oclif.manifest.json";

/** Lists the roots of the package in `packageRoot` and of the plugins it lists in `oclif.plugins`, which its tarball bundles. */
const listCorePlugins = async (packageRoot: string) => {
  const config = await Config.load({
    root: packageRoot,
    devPlugins: false,
    userPlugins: false,
  });

  return config
    .getPluginsList()
    .filter((plugin) => plugin.type === "core")
    .map((plugin) => realpathSync(plugin.root));
};

/** Builds a plugin's manifest from its commands, as `oclif manifest` does, and writes it into its folder. */
const writeManifest = async (pluginRoot: string) => {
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
    path.join(pluginRoot, manifestFile),
    `${JSON.stringify(plugin.manifest, null, 2)}\n`
  );
};

/** Writes the oclif manifest of the package in `packageRoot` and of every plugin it bundles. */
export const writeManifests = async (packageRoot: string) => {
  const pluginRoots = await listCorePlugins(packageRoot);

  await Promise.all(pluginRoots.map(writeManifest));
};

/** Removes the manifests that {@link writeManifests} wrote. */
export const removeManifests = async (packageRoot: string) => {
  for (const pluginRoot of await listCorePlugins(packageRoot)) {
    rmSync(path.join(pluginRoot, manifestFile), { force: true });
  }
};
