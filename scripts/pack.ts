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

// Packs the plugin with the legacy plugin from packages/legacy inside it. The
// legacy plugin is never published: the tarball carries it as a bundled
// dependency, with its own dependencies in its own node_modules, so it shares
// none with this package. pnpm packs bundled dependencies only from a hoisted
// node_modules, so the repo keeps pnpm's isolated one and the legacy plugin is
// installed with npm in a temporary folder instead.

import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";

const legacy = "@adobe/aio-cli-plugin-commerce-legacy";
const root = path.resolve(import.meta.dirname, "..");
const [destination] = process.argv.slice(2);

if (destination === undefined) {
  throw new Error("Usage: node scripts/pack.ts <destination>");
}

const run = (command: string, args: string[], cwd: string) => {
  execFileSync(command, args, { cwd, stdio: "inherit" });
};

const work = mkdtempSync(path.join(tmpdir(), "aio-commerce-pack-"));

/** Creates a folder inside the temporary folder and returns its path. */
const folder = (name: string) => {
  const created = path.join(work, name);

  mkdirSync(created);

  return created;
};

/** Packs a workspace package into its own folder and returns the tarball's path. */
const pack = (filter: string) => {
  const packed = folder(filter === "." ? "plugin" : "legacy");

  run("pnpm", ["--filter", filter, "pack", "--pack-destination", packed], root);

  const [tarball] = readdirSync(packed);

  if (tarball === undefined) {
    throw new Error(`pnpm pack wrote no tarball for ${filter}`);
  }

  return path.join(packed, tarball);
};

/** Installs the packed legacy plugin with npm and returns its folder, dependencies included. */
const installLegacy = (tarball: string) => {
  const install = folder("install");

  run("npm", ["init", "--yes"], install);

  run("npm", ["pkg", "set", `dependencies.${legacy}=file:${tarball}`], install);

  // `shallow` keeps every dependency of the legacy plugin inside its own node_modules.
  run(
    "npm",
    [
      "install",
      "--omit=dev",
      "--install-strategy=shallow",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--no-package-lock",
    ],
    install
  );

  return path.join(install, "node_modules", legacy);
};

/** Unpacks the plugin, adds the legacy plugin as a bundled dependency and packs it again. */
const bundle = (tarball: string, legacyFolder: string, output: string) => {
  const staged = folder("staged");
  const unpacked = path.join(staged, "package");

  run("tar", ["-xzf", tarball, "-C", staged], staged);

  cpSync(legacyFolder, path.join(unpacked, "node_modules", legacy), {
    recursive: true,
    verbatimSymlinks: true,
  });

  run("npm", ["pkg", "set", `bundleDependencies[]=${legacy}`], unpacked);

  mkdirSync(output, { recursive: true });

  run(
    "npm",
    ["pack", "--ignore-scripts", "--pack-destination", output],
    unpacked
  );
};

try {
  const plugin = pack(".");
  const legacyPlugin = pack(legacy);

  bundle(plugin, installLegacy(legacyPlugin), path.resolve(root, destination));
} finally {
  rmSync(work, { force: true, recursive: true });
}
