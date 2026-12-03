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

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { removeManifests, writeManifests } from "#manifest";

interface FixturePlugin {
  root: string;
  name: string;
  command: string;
  bundles?: string;
}

let root = "";

// pnpm links a workspace package into node_modules.
const bundledRoot = () => path.join(root, "node_modules", "bundled");

const writePlugin = (plugin: FixturePlugin) => {
  mkdirSync(path.join(plugin.root, "commands"), { recursive: true });

  writeFileSync(
    path.join(plugin.root, "package.json"),
    JSON.stringify({
      name: plugin.name,
      version: "1.0.0",
      type: "module",
      ...(plugin.bundles !== undefined && {
        dependencies: { [plugin.bundles]: "1.0.0" },
        bundledDependencies: [plugin.bundles],
      }),
      oclif: {
        commands: "./commands",
        plugins: plugin.bundles === undefined ? [] : [plugin.bundles],
      },
    })
  );

  writeFileSync(
    path.join(plugin.root, "commands", `${plugin.command}.js`),
    ["export default class Command {", "  static async run() {}", "}"].join(
      "\n"
    )
  );
};

const manifestFile = (pluginRoot: string) =>
  path.join(pluginRoot, "oclif.manifest.json");

describe("plugin manifests", () => {
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "plugin-manifest-test-"));

    writePlugin({ root, name: "facade", command: "hello", bundles: "bundled" });

    writePlugin({
      root: path.join(root, "packages", "bundled"),
      name: "bundled",
      command: "bye",
    });

    mkdirSync(path.join(root, "node_modules"));

    symlinkSync(path.join("..", "packages", "bundled"), bundledRoot());
  });

  afterEach(() => {
    rmSync(root, { recursive: true });
  });

  it("writes the manifest of the package and of every plugin it bundles", async () => {
    await writeManifests(root);

    expect(JSON.parse(readFileSync(manifestFile(root), "utf-8"))).toMatchObject(
      {
        commands: { hello: { relativePath: ["commands", "hello.js"] } },
      }
    );

    expect(
      JSON.parse(readFileSync(manifestFile(bundledRoot()), "utf-8"))
    ).toMatchObject({
      commands: { bye: { relativePath: ["commands", "bye.js"] } },
    });
  });

  it("removes the manifests it wrote", async () => {
    await writeManifests(root);

    await removeManifests(root);

    expect(existsSync(manifestFile(root))).toBeFalsy();

    expect(existsSync(manifestFile(bundledRoot()))).toBeFalsy();
  });
});
