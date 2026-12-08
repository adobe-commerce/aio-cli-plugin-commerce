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

import { readSelectedOrg } from "@adobe/aio-cli-lib-commerce";

import { createHookSession } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/ccm/api-client";
import { selectorUrl } from "#lib/instance/context/resolve";
import {
  readInstanceEntry,
  readSavedInstance,
} from "#lib/instance/context/store";
import { parseInstanceUrl } from "#lib/instance/context/url";

import type { Interfaces } from "@oclif/core";

/** What a plugin passes to the `commerce:instance:resolve` hook. */
export interface InstanceResolveOptions {
  /** The folder whose `.aio` to read, such as the root of the app project. */
  root: string;
  /** What the user passed to `-i, --instance`, if anything: a base URL, a tenant id or an alias. */
  selector?: string;
}

/**
 * The `commerce:instance:resolve` hook, which other plugins run to learn the instance a command
 * acts on: the selector, else the instance bound in the `.aio` at `root`, else the global
 * selection. The `AIO_*` variables are never read, and the organization is not checked. A tenant id,
 * or a URL that opens an instance in a browser, is looked up in Commerce Cloud Manager with aio's
 * login, which the hook never starts. With `DEBUG` set, it writes diagnostics on stderr.
 *
 * @param options - The root and the selector, and the oclif config the hook runs with.
 *
 * @returns The instance as `aio commerce instance use` saves it, with `source` set to `selector`,
 * `local` or `global`, or `null` when no instance is selected. A saved SaaS instance has the region
 * and environment of its Commerce Cloud Manager record; an instance the selector names has none.
 * When the source is not `global`, `global` holds the global selection as saved, or `null` when
 * there is none or it is not an instance.
 *
 * @throws {CommandError} `invalid-instance` if the selector is neither a URL, a tenant id nor an
 * alias, and `invalid-instance-url`, `invalid-saas-host` or `invalid-saas-tenant` if its URL is not
 * an instance's base URL. `invalid-saas-host` has the base URL in `details.baseUrl` when the URL
 * opens an instance of the organization in a browser.
 * @throws {CommandError} `instance-not-found` if no instance of the organization has the tenant id.
 * @throws {CommandError} `not-logged-in` if aio has no usable login for a lookup, or a `ccm-` code
 * if Commerce Cloud Manager fails.
 * @throws {CommandError} `alias-org-mismatch` if the selector is an alias of another organization
 * only.
 * @throws {CommandError} `org-required` if a selector is given and aio has no organization selected.
 * @throws {CommandError} `invalid-context` if the saved entry or the aliases are invalid.
 */
export default async function resolve({
  root,
  selector,
  config,
}: InstanceResolveOptions & { config: Interfaces.Config }) {
  const { session, diagnostics } = createHookSession(config);
  const ccm = createCommerceCloudManagerClient({ auth: session, diagnostics });

  const instance =
    selector === undefined
      ? readSavedInstance(root)
      : {
          orgId: readSelectedOrg(),
          ...parseInstanceUrl(
            await selectorUrl(selector, { ccm, diagnostics })
          ),
          source: "selector" as const,
        };

  if (instance === null || instance.source === "global") {
    return instance;
  }

  return { ...instance, global: readInstanceEntry("global") };
}
