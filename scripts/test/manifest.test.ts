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

import { removeManifests, writeManifests } from "#manifest";
import { createWorkspace } from "#test/fixtures/workspace";

let workspace = { root: "", bundledRoot: "" };

const manifestFile = (pluginRoot: string) =>
  path.join(pluginRoot, "oclif.manifest.json");

describe("plugin manifests", () => {
  beforeEach(() => {
    workspace = createWorkspace();
  });

  afterEach(() => {
    rmSync(workspace.root, { recursive: true });
  });

  it("writes the manifest of the package and of every plugin it bundles", async () => {
    await writeManifests(workspace.root);

    expect(
      JSON.parse(readFileSync(manifestFile(workspace.root), "utf-8"))
    ).toMatchObject({
      commands: { hello: { relativePath: ["commands", "hello.js"] } },
    });

    expect(
      JSON.parse(readFileSync(manifestFile(workspace.bundledRoot), "utf-8"))
    ).toMatchObject({
      commands: { bye: { relativePath: ["commands", "bye.js"] } },
    });
  });

  it("removes the manifests it wrote", async () => {
    await writeManifests(workspace.root);

    await removeManifests(workspace.root);

    expect(existsSync(manifestFile(workspace.root))).toBeFalsy();

    expect(existsSync(manifestFile(workspace.bundledRoot))).toBeFalsy();
  });
});
