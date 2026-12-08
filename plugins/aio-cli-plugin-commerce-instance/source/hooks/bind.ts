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

import { createHookSession } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/ccm/api-client";
import { findInstance } from "#lib/instance/context/resolve";
import { bindInstance, unbindInstance } from "#lib/instance/context/store";

import type { Interfaces } from "@oclif/core";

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
 * The organization is the one aio is logged in to. A SaaS instance is looked up in Commerce Cloud
 * Manager with aio's login, which the hook never starts, for its name, region and environment.
 * Clearing leaves a `.aio` that binds nothing as it is. With `DEBUG` set, it writes diagnostics on
 * stderr.
 *
 * @param options - The root and the base URL, and the oclif config the hook runs with.
 *
 * @returns The instance as bound, or `null` when the binding is cleared.
 *
 * @throws {CommandError} `invalid-instance-url`, `invalid-saas-host` or `invalid-saas-tenant` if
 * the base URL is not an instance's.
 * @throws {CommandError} `org-required` if aio has no organization selected, or `not-logged-in`
 * instead when aio has no usable login either.
 * @throws {CommandError} `not-logged-in` if aio has no usable login for a SaaS instance.
 * @throws {CommandError} `instance-not-found` or `instance-forbidden` if the organization has no
 * SaaS instance at the base URL that the user can access, or a `ccm-` code if Commerce Cloud
 * Manager fails.
 * @throws {CommandError} `invalid-project-file` if the `.aio` at `root` has content aio can't
 * parse, which it would replace.
 */
export default async function bind({
  root,
  baseUrl,
  config,
}: InstanceBindOptions & { config: Interfaces.Config }) {
  if (baseUrl === null) {
    unbindInstance(root);

    return null;
  }

  const { session, diagnostics, readOrg } = createHookSession(config);
  const ccm = createCommerceCloudManagerClient({ auth: session, diagnostics });

  return await bindInstance(
    root,
    await findInstance(baseUrl, { ccm, diagnostics, readOrg })
  );
}
