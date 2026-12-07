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
  readAioConfig,
  writeAioConfig,
} from "@adobe/aio-cli-lib-commerce/project";

import { getOrgId } from "#lib/auth/session";
import { INSTANCE_KEY } from "#lib/instance/context/store";
import { parseInstanceUrl } from "#lib/instance/context/url";

import type { SavedInstance } from "#lib/instance/context/store";

/** What a plugin passes to the `commerce:instance:bind` hook. */
export interface InstanceBindOptions {
  /** The folder whose `.aio` to write, such as the root of the app project. */
  root: string;
  /** The base URL of the instance to bind, or `null` to clear the binding. */
  baseUrl: string | null;
}

/**
 * The `commerce:instance:bind` hook, which other plugins run to bind an instance to the `.aio` at
 * `root`, as `aio commerce instance use` saves it in aio's global config, or to clear that binding.
 * The organization is the one aio is logged in to. Clearing leaves a `.aio` that binds nothing as
 * it is.
 *
 * @param options - The root and the base URL.
 *
 * @returns The instance as bound, or `null` when the binding is cleared.
 *
 * @throws {CommandError} `invalid-instance-url`, `invalid-saas-host` or `invalid-saas-tenant` if
 * the base URL is not an instance's.
 * @throws {CommandError} `org-required` if aio has no organization selected.
 * @throws {CommandError} `invalid-project-file` if the `.aio` at `root` has content aio can't
 * parse, which it would replace.
 */
export default async function bind({ root, baseUrl }: InstanceBindOptions) {
  if (baseUrl === null) {
    if (readAioConfig(root, INSTANCE_KEY)?.source === "local") {
      await writeAioConfig(root, INSTANCE_KEY, null);
    }

    return null;
  }

  const instance: SavedInstance = {
    orgId: getOrgId(),
    ...parseInstanceUrl(baseUrl),
  };

  await writeAioConfig(root, INSTANCE_KEY, instance);

  return instance;
}
