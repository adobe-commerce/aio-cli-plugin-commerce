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

// Installs the packed tarballs together with plain npm, as aio installs a plugin, and runs a
// command of each family through the facade. Usage: smoke-install.ts <folder with the tarballs>.

import process from "node:process";

import { installTarballs, runCommands } from "#smoke";

const [tarballFolder] = process.argv.slice(2);

if (tarballFolder === undefined) {
  throw new Error("Pass the folder that holds the packed tarballs.");
}

const root = installTarballs(tarballFolder);

runCommands(root);

process.stdout.write(`Smoke install passed in ${root}\n`);
