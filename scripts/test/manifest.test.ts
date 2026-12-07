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

import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { removeManifest, writeManifest } from "#manifest";
import { createPlugin } from "#test/fixtures/plugin";

let root = "";

const manifestFile = () => path.join(root, "oclif.manifest.json");

describe("plugin manifest", () => {
  beforeEach(() => {
    root = createPlugin();
  });

  afterEach(() => {
    rmSync(root, { recursive: true });
  });

  it("writes the manifest of the plugin's own commands", async () => {
    await writeManifest(root);

    expect(JSON.parse(readFileSync(manifestFile(), "utf-8"))).toMatchObject({
      commands: { hello: { relativePath: ["commands", "hello.js"] } },
    });
  });

  it("removes the manifest it wrote", async () => {
    await writeManifest(root);

    removeManifest(root);

    expect(existsSync(manifestFile())).toBeFalsy();
  });
});
