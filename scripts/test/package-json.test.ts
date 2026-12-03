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

import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import {
  resolveBundledPackageJsons,
  restoreBundledPackageJsons,
} from "#package-json";
import { createWorkspace } from "#test/fixtures/workspace";

let workspace = { root: "", bundledRoot: "" };

const readBundledPackageJson = () =>
  readFileSync(path.join(workspace.bundledRoot, "package.json"), "utf-8");

describe("bundled package.json", () => {
  beforeEach(() => {
    workspace = createWorkspace({
      dependencies: { ky: "catalog:", sibling: "workspace:^", open: "^11.0.4" },
      devDependencies: { msw: "catalog:" },
    });

    mkdirSync(path.join(workspace.root, "node_modules", "sibling"));

    writeFileSync(
      path.join(workspace.root, "node_modules", "sibling", "package.json"),
      JSON.stringify({ name: "sibling", version: "1.2.3" })
    );
  });

  afterEach(() => {
    rmSync(workspace.root, { recursive: true });
  });

  it("gets the ranges pnpm publishes and no dev dependencies while packing", async () => {
    await resolveBundledPackageJsons(workspace.root);

    const packageJson: unknown = JSON.parse(readBundledPackageJson());

    expect(packageJson).toMatchObject({
      dependencies: { ky: "^2.2.0", sibling: "^1.2.3", open: "^11.0.4" },
    });

    expect(packageJson).not.toHaveProperty("devDependencies");
  });

  it("gets its original content back after packing", async () => {
    const original = readBundledPackageJson();

    await resolveBundledPackageJsons(workspace.root);

    await restoreBundledPackageJsons(workspace.root);

    expect(readBundledPackageJson()).toBe(original);
  });
});
