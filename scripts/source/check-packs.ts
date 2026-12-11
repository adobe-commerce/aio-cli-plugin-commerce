#!/usr/bin/env node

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

// Release CI packs the public packages into an empty folder and runs this on it before it
// publishes. aio's own plugins once shipped without their oclif manifests although their
// prepack scripts were unchanged, and without one oclif imports every command on each run.

import { readdirSync } from "node:fs";
import path from "node:path";
import process from "node:process";

import { findManifestProblems } from "#manifest";
import { readTarball } from "#tarball";

import type { Manifest, PackageJson } from "#manifest";

const [folder] = process.argv.slice(2);

if (folder === undefined) {
  console.error("Usage: plugin-check-packs <folder with the package tarballs>");
  process.exit(2);
}

const tarballs = await Promise.all(
  readdirSync(folder)
    .filter((name) => name.endsWith(".tgz"))
    .map(async (file) => ({
      file,
      files: await readTarball(path.join(folder, file)),
    }))
);

let checked = 0;

for (const { file, files } of tarballs) {
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- pnpm wrote it, and the check reads only the fields of the type.
  const pkg: PackageJson = JSON.parse(
    files.get("package/package.json") ?? "{}"
  );

  if (pkg.oclif?.commands === undefined) {
    continue;
  }

  const text = files.get("package/oclif.manifest.json");

  // oxlint-disable-next-line typescript/no-unsafe-assignment -- findManifestProblems checks each field of the type it reads.
  const manifest: Manifest | undefined =
    text === undefined ? undefined : JSON.parse(text);

  const problems = findManifestProblems(manifest, pkg.version);

  const messages = {
    missing: "has no oclif.manifest.json",
    "no-commands": "has an oclif.manifest.json with no commands",
    "version-mismatch": `has an oclif.manifest.json for version ${manifest?.version ?? "none"}, not ${pkg.version}`,
  };

  checked += 1;

  for (const problem of problems) {
    console.error(`${file} ${messages[problem]}.`);
  }

  if (problems.length === 0) {
    const count = Object.keys(manifest?.commands ?? {}).length;

    console.log(
      `${file} has an oclif.manifest.json for version ${pkg.version} with ${count} ${count === 1 ? "command" : "commands"}.`
    );
  } else {
    process.exitCode = 1;
  }
}

if (checked === 0) {
  console.error(`${folder} holds no tarball of a plugin with commands.`);
  process.exitCode = 1;
}
