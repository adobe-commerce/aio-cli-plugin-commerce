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
import { globSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import * as v from "valibot";

const facade = "@adobe/aio-cli-plugin-commerce";

/** One command of each family, run through the facade, and what its output must contain. */
const commands = [
  { args: ["commerce", "instance", "where", "--json"], expect: '"status"' },
  { args: ["commerce", "extensibility", "--help"], expect: "app-setup" },
  { args: ["commerce", "app", "--help"], expect: "commerce app doctor" },
];

const packageJsonSchema = v.object({ name: v.string(), version: v.string() });

const readPackageJson = (file: string) =>
  v.parse(
    packageJsonSchema,
    JSON.parse(
      execFileSync("tar", ["-xOzf", file, "package/package.json"], {
        encoding: "utf-8",
      })
    )
  );

/**
 * Installs every tarball in `tarballFolder` into a new temporary folder with plain npm, as aio
 * installs a plugin, with dev dependencies left out and no user npm config. Fails when a package
 * from a tarball is installed a second time, because a dependent's range didn't match its version.
 *
 * @returns The folder the packages were installed in.
 */
export const installTarballs = (tarballFolder: string) => {
  const tarballs = globSync(path.resolve(tarballFolder, "*.tgz"));
  const packages = tarballs.map(readPackageJson);
  const names = packages.map((pkg) => pkg.name);
  const repeated = names.filter((name, index) => names.indexOf(name) !== index);

  if (repeated.length > 0) {
    throw new Error(
      `${tarballFolder} holds more than one tarball of ${repeated.join(", ")}.`
    );
  }

  if (!names.includes(facade)) {
    throw new Error(`No ${facade} tarball in ${tarballFolder}.`);
  }

  const root = mkdtempSync(path.join(tmpdir(), "smoke-install-"));
  const userconfig = path.join(root, "npmrc");

  writeFileSync(userconfig, "");

  writeFileSync(path.join(root, "package.json"), '{ "private": true }\n');

  execFileSync(
    "npm",
    [
      "install",
      ...tarballs,
      "--omit",
      "dev",
      "--no-audit",
      "--no-fund",
      "--userconfig",
      userconfig,
    ],
    { cwd: root, stdio: "inherit" }
  );

  for (const pkg of packages) {
    const copies = globSync(`node_modules/**/${pkg.name}/package.json`, {
      cwd: root,
    });

    if (copies.length !== 1) {
      throw new Error(
        `${pkg.name} is installed ${copies.length} times: ${copies.join(", ")}`
      );
    }
  }

  return root;
};

/** Runs one command of each family through the facade's `bin/run.js`, with aio's config in `root`. */
export const runCommands = (root: string) => {
  const aio = path.join(root, "aio");

  mkdirSync(aio);

  const configFile = path.join(aio, "config.json");

  writeFileSync(configFile, '{ "aio-cli-telemetry": { "optOut": true } }\n');

  const env = {
    ...process.env,
    AIO_CONFIG_FILE: configFile,
    AIO_CONFIG_DIR: aio,
    AIO_DATA_DIR: aio,
    AIO_CACHE_DIR: aio,
    XDG_CONFIG_HOME: aio,
    XDG_DATA_HOME: aio,
    XDG_CACHE_HOME: aio,
  };

  const run = path.join(root, "node_modules", facade, "bin", "run.js");

  for (const { args, expect } of commands) {
    const output = execFileSync(process.execPath, [run, ...args], {
      cwd: root,
      encoding: "utf-8",
      env,
      stdio: ["ignore", "pipe", "inherit"],
    });

    if (!output.includes(expect)) {
      throw new Error(`\`${args.join(" ")}\` printed no ${expect}:\n${output}`);
    }

    process.stdout.write(`ok: ${args.join(" ")}\n`);
  }
};
