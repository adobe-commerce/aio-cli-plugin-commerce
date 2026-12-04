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

// Without a manifest, oclif imports every command of a plugin on each run to list them.
// prepack writes one into each plugin the tarball carries, and postpack removes them, so a
// checkout never loads a stale one. pnpm resolves `catalog:` and `workspace:` ranges only
// in the package it packs, and npm can't install a bundled plugin that still has them.

import process from "node:process";

import { writeManifests } from "#manifest";
import { resolveBundledPackageJsons } from "#package-json";

await resolveBundledPackageJsons(process.cwd());

await writeManifests(process.cwd());
