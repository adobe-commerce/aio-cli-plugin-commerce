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

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import * as v from "valibot";

import { listPackedPlugins } from "#plugins";

const dependenciesSchema = v.record(v.string(), v.string());

const packageJsonSchema = v.looseObject({
  version: v.string(),
  dependencies: v.optional(dependenciesSchema),
});

const readPackageJson = (file: string) =>
  v.parse(packageJsonSchema, JSON.parse(readFileSync(file, "utf-8")));

/** Turns a `workspace:` range into the range pnpm publishes for it. */
const resolveWorkspaceRange = (range: string, version: string) => {
  if (range === "*") {
    return version;
  }

  return range === "^" || range === "~" ? `${range}${version}` : range;
};

/** Replaces the `catalog:` and `workspace:` ranges in a bundled plugin's dependencies, which npm can't read. */
const resolveDependencies = (
  pluginRoot: string,
  dependencies: Record<string, string>
) => {
  const require = createRequire(path.join(pluginRoot, "package.json"));
  let catalog: Record<string, string> | undefined;

  return Object.fromEntries(
    Object.entries(dependencies).map(([name, range]) => {
      if (range === "catalog:") {
        catalog ??= v.parse(
          dependenciesSchema,
          JSON.parse(
            execFileSync("pnpm", ["config", "get", "catalog"], {
              cwd: pluginRoot,
              encoding: "utf-8",
            })
          )
        );

        const catalogRange = catalog[name];

        if (catalogRange === undefined) {
          throw new Error(`${name} uses catalog: but isn't in the catalog`);
        }

        return [name, catalogRange];
      }

      if (range.startsWith("workspace:")) {
        const { version } = readPackageJson(
          require.resolve(`${name}/package.json`)
        );

        return [
          name,
          resolveWorkspaceRange(range.slice("workspace:".length), version),
        ];
      }

      return [name, range];
    })
  );
};

/** Lists the package.json files of the plugins the package in `packageRoot` bundles. */
const listBundledPackageJsons = async (packageRoot: string) => {
  const plugins = await listPackedPlugins(packageRoot);

  return plugins
    .filter((plugin) => plugin.bundled)
    .map((plugin) => ({
      root: plugin.root,
      file: path.join(plugin.root, "package.json"),
    }));
};

/**
 * Writes the package.json of every plugin the package in `packageRoot` bundles with the ranges pnpm
 * would publish and without dev dependencies, and keeps the original beside it. pnpm resolves ranges
 * only in the package it packs, and npm reads the ranges of every bundled package, dev ones included.
 */
export const resolveBundledPackageJsons = async (packageRoot: string) => {
  for (const { root, file } of await listBundledPackageJsons(packageRoot)) {
    // A pack that stopped before postpack left the original here; keep it.
    if (!existsSync(`${file}.orig`)) {
      const packageJson = readPackageJson(file);

      renameSync(file, `${file}.orig`);

      writeFileSync(
        file,
        `${JSON.stringify(
          {
            ...packageJson,
            dependencies: resolveDependencies(
              root,
              packageJson.dependencies ?? {}
            ),
            devDependencies: undefined,
          },
          null,
          2
        )}\n`
      );
    }
  }
};

/** Puts back the package.json files that {@link resolveBundledPackageJsons} replaced. */
export const restoreBundledPackageJsons = async (packageRoot: string) => {
  for (const { file } of await listBundledPackageJsons(packageRoot)) {
    if (existsSync(`${file}.orig`)) {
      renameSync(`${file}.orig`, file);
    }
  }
};
