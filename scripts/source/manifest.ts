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

import { rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { Plugin, settings } from "@oclif/core";

import type { Command } from "@oclif/core";

const manifestFile = "oclif.manifest.json";

/** Builds the manifest of the plugin in `root` from its commands, as `oclif manifest` does, and writes it into its folder. */
export const writeManifest = async (root: string) => {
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

  writeFileSync(
    path.join(root, manifestFile),
    `${JSON.stringify(plugin.manifest, null, 2)}\n`
  );
};

/** Removes the manifest that {@link writeManifest} wrote. */
export const removeManifest = (root: string) => {
  rmSync(path.join(root, manifestFile), { force: true });
};

/** The fields of an oclif manifest that {@link findManifestProblems} reads. */
export interface Manifest {
  commands?: Record<string, Partial<Command.Cached>>;
  version?: string;
}

/** The fields of a package's `package.json` that tell a plugin with commands. */
export interface PackageJson {
  oclif?: { commands?: string };
  version: string;
}

/**
 * Finds what is wrong with the manifest a plugin's tarball holds: none at all, no commands, or a
 * version other than the `version` of the tarball's `package.json`. Returns no problem for a good one.
 */
export const findManifestProblems = (
  manifest: Manifest | undefined,
  version: string
) => {
  if (manifest === undefined) {
    return ["missing"] as const;
  }

  const problems: ("no-commands" | "version-mismatch")[] = [];

  if (Object.keys(manifest.commands ?? {}).length === 0) {
    problems.push("no-commands");
  }

  if (manifest.version !== version) {
    problems.push("version-mismatch");
  }

  return problems;
};
