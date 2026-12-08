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

import { createDiagnostics, readToken } from "@adobe/aio-cli-lib-commerce";

import { createSession } from "#lib/auth/session";
import { findInstance } from "#lib/instance/context/resolve";
import { bindInstance, unbindInstance } from "#lib/instance/context/store";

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
 * Manager with aio's login, which the hook never starts, for its region and environment. Clearing
 * leaves a `.aio` that binds nothing as it is. With `DEBUG` set, it writes diagnostics on stderr.
 *
 * @param options - The root and the base URL.
 *
 * @returns The instance as bound, or `null` when the binding is cleared.
 *
 * @throws {CommandError} `invalid-instance-url`, `invalid-saas-host` or `invalid-saas-tenant` if
 * the base URL is not an instance's.
 * @throws {CommandError} `org-required` if aio has no organization selected.
 * @throws {CommandError} `not-logged-in` if aio has no usable login for a SaaS instance.
 * @throws {CommandError} `instance-not-found` or `instance-forbidden` if the organization has no
 * SaaS instance at the base URL that the user can access, or a `ccm-` code if Commerce Cloud
 * Manager fails.
 * @throws {CommandError} `invalid-project-file` if the `.aio` at `root` has content aio can't
 * parse, which it would replace.
 */
export default async function bind({ root, baseUrl }: InstanceBindOptions) {
  if (baseUrl === null) {
    unbindInstance(root);

    return null;
  }

  const diagnostics = createDiagnostics({
    enabled: (process.env.DEBUG ?? "") !== "",
    stream: process.stderr,
  });

  const session = createSession({
    readToken: async () =>
      await readToken({
        stderr: process.stderr,
        interactive: false,
        diagnostics,
      }),
    diagnostics,
  });

  return await bindInstance(
    root,
    await findInstance(baseUrl, { session, diagnostics })
  );
}
