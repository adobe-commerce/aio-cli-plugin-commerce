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

import path from "node:path";

import config from "@adobe/aio-lib-core-config";
import type { JsonValue } from "type-fest";
import * as v from "valibot";

import { invalidProjectFile, readOptionalFile } from "#lib/project/files";

/** The project's aio config file, which aio reads from the current folder. */
const LOCAL_FILE = ".aio";

/**
 * The methods of aio's config used here, which the vendor types don't declare. They don't use
 * `this`, so the parsed copy calls them as aio does.
 */
const configSchema = v.object({ get: v.function(), set: v.function() });

/** A value of aio's config from one file, which skips the `AIO_*` variables. */
const getFrom = (key: string, source: "local" | "global") =>
  v.parse(configSchema, config).get(key, source);

/**
 * Runs `action` with aio's config loaded for `root`, which aio takes from the current folder.
 * The folder and the config are restored after, and so are the variables that loading the
 * project's dot-env file added.
 */
const inProject = <T>(root: string, action: () => T) => {
  const previous = process.cwd();

  process.chdir(root);

  try {
    config.reload();

    return action();
  } finally {
    process.chdir(previous);

    config.reload();
  }
};

/**
 * A value of aio's config for the project at `root`: from its `.aio` file first, then from the
 * user's global config. The `AIO_*` variables are not read, so the result is what the files hold.
 *
 * @param root - The project's folder.
 * @param key - The dotted key, such as `console.project.id`.
 *
 * @returns The value and the file it came from, or `undefined` when neither sets it.
 */
export const readAioConfig = (root: string, key: string) =>
  inProject(root, () =>
    (["local", "global"] as const)
      .map((source) => ({ source, value: getFrom(key, source) }))
      .find(({ value }) => value !== undefined && value !== null)
  );

/**
 * Sets a value in the project's `.aio` file, creating it if needed.
 *
 * @param root - The project's folder.
 * @param key - The dotted key, such as `console.project.id`.
 * @param value - The value, which aio stores as JSON or YAML.
 *
 * @throws {CommandError} `invalid-project-file` if `.aio` has content aio can't parse, which
 * aio would replace.
 */
export const writeAioConfig = async (
  root: string,
  key: string,
  value: JsonValue
) => {
  const content = await readOptionalFile(path.join(root, LOCAL_FILE));

  inProject(root, () => {
    // aio reads a file it can't parse as no values.
    const parsed = v.is(v.looseObject({}), getFrom("", "local"));

    if (content !== undefined && content.trim() !== "" && !parsed) {
      throw invalidProjectFile(
        LOCAL_FILE,
        "aio can't parse it as JSON or YAML."
      );
    }

    v.parse(configSchema, config).set(key, value, true);
  });
};
