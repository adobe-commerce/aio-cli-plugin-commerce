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

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import aioConfig from "@adobe/aio-lib-core-config";

import type { JsonObject } from "type-fest";

/** What {@link createTempAioConfig} writes in aio's global config. */
interface TempAioConfigOptions {
  /**
   * aio's `cli` login, by default with the token `test-user-token` valid for an hour, or `false`
   * for none.
   */
  login?: false | { token?: string; expiresInMs?: number };
  /**
   * The organization `aio console org select` saves, `org@AdobeOrg` by default, or `false` for
   * none.
   */
  org?: false | { code: string; id?: number; name?: string };
  /** The project and workspace `aio console workspace select` saves next to the organization. */
  workspace?: {
    projectId: string;
    projectName?: string;
    id: string;
    name?: string;
  };
  /** The file's other top-level keys. */
  config?: JsonObject;
}

/**
 * Points aio's config at a global config file in a new temporary folder, with a login and an
 * organization by default, and a workspace when given, and reloads it. It clears every `AIO_*` variable and `DEBUG`, and sets
 * `AIO_CONFIG_FILE`, `XDG_CONFIG_HOME` and `HOME` in the real environment, so child processes see
 * the same config.
 *
 * Run `cleanup` after the test runner restores its own stubs of the environment.
 *
 * @param options - The login, the organization, the workspace and the file's other keys.
 * @returns The folder, the file, `write`, which replaces the file's other keys and reloads, and
 * `cleanup`, which puts back the `process.env` object and the variables it changed, reloads and
 * removes the folder.
 * @example
 * ```ts
 * beforeEach(async () => {
 *   const { cleanup } = await createTempAioConfig();
 *
 *   return cleanup;
 * });
 * ```
 */
export const createTempAioConfig = async ({
  login = {},
  org = { code: "org@AdobeOrg" },
  workspace,
  config = {},
}: TempAioConfigOptions = {}) => {
  const { env } = process;
  const folder = await mkdtemp(path.join(tmpdir(), "aio-config-"));
  const file = path.join(folder, "aio");

  const saved = Object.fromEntries(
    [
      ...Object.keys(env).filter((name) => name.startsWith("AIO_")),
      "AIO_CONFIG_FILE",
      "DEBUG",
      "HOME",
      "XDG_CONFIG_HOME",
    ].map((name) => [name, env[name]])
  );

  for (const name of Object.keys(saved)) {
    // oxlint-disable-next-line typescript/no-dynamic-delete -- process.env stores undefined as a string.
    delete env[name];
  }

  env.AIO_CONFIG_FILE = file;
  env.XDG_CONFIG_HOME = folder;
  env.HOME = folder;

  const cli = login !== false && {
    access_token: {
      token: login.token ?? "test-user-token",
      expiry: Date.now() + (login.expiresInMs ?? 3_600_000),
    },
  };

  const selection = {
    ...(org !== false && { org }),
    ...(workspace && {
      project: { id: workspace.projectId, name: workspace.projectName },
      workspace: { id: workspace.id, name: workspace.name },
    }),
  };

  const write = async (content: JsonObject) => {
    await writeFile(
      file,
      JSON.stringify({
        ...content,
        ...(Object.keys(selection).length > 0 && { console: selection }),
        ...(cli !== false && { ims: { contexts: { cli } } }),
      })
    );

    aioConfig.reload();
  };

  await write(config);

  const cleanup = async () => {
    // aio's config replaces process.env with a copy when it loads a project's dot-env file.
    process.env = env;

    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) {
        // oxlint-disable-next-line typescript/no-dynamic-delete -- process.env stores undefined as a string.
        delete env[name];
      } else {
        env[name] = value;
      }
    }

    aioConfig.reload();

    await rm(folder, { recursive: true, force: true });
  };

  return { folder, file, write, cleanup };
};
