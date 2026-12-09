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

import { findSelectedOrg } from "@adobe/aio-cli-lib-commerce";

import { createHookSession } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/ccm/api-client";
import { aliasesOf } from "#lib/instance/context/aliases";
import { selectorInstance } from "#lib/instance/context/resolve";
import {
  getInstance,
  readInstanceEntry,
  readSavedInstance,
  savedInstances,
} from "#lib/instance/context/store";
import { instanceUrls, parseInstanceUrl } from "#lib/instance/context/url";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { Interfaces } from "@oclif/core";
import type { CommerceCloudManagerClient } from "#lib/ccm/api-client";
import type { Tenant } from "#lib/ccm/types";

/** What a plugin passes to the `commerce:instance:resolve` hook. */
export interface InstanceResolveOptions {
  /** The folder whose `.aio` to read, such as the root of the app project. */
  root: string;
  /** What the user passed to `-i, --instance`, if anything: a base URL, a tenant id or an alias. */
  selector?: string;
  /**
   * Whether a saved instance must belong to the organization aio is logged in to, as the instance
   * commands require.
   */
  checkOrg?: boolean;
}

// The name of the organization's SaaS instance at `baseUrl` in Commerce Cloud Manager. A failed
// lookup only costs the name in messages, so it goes to diagnostics and the hook goes on.
const lookUpName = async (
  baseUrl: string,
  {
    ccm,
    diagnostics,
    readOrg,
  }: {
    ccm: CommerceCloudManagerClient;
    diagnostics: Diagnostics;
    readOrg: () => Promise<string>;
  }
) => {
  let tenants: readonly Tenant[] = [];

  try {
    ({ tenants } = await ccm.listTenants({ ownerId: await readOrg() }));
  } catch (error) {
    diagnostics.debug("Couldn't look up the instance's name", {
      baseUrl,
      error,
    });
  }

  return tenants.find(
    (tenant) =>
      tenant.state !== "DEPROVISIONED" &&
      instanceUrls(tenant).baseUrl === baseUrl
  )?.name;
};

/**
 * The `commerce:instance:resolve` hook, which other plugins run to learn the instance a command
 * acts on: the selector, else the instance bound in the `.aio` at `root`, else the global
 * selection. The `AIO_*` variables are never read. The organization of a saved instance is checked
 * only with `checkOrg`. A tenant id, a URL that opens an instance in a browser, or the base URL of
 * a SaaS instance with no alias and no saved name, is looked up in Commerce Cloud Manager with aio's
 * login, which the hook never starts. With `DEBUG` set, it writes
 * diagnostics on stderr.
 *
 * @param options - The root, the selector and whether to check the organization, and the oclif
 * config the hook runs with.
 *
 * @returns The instance as `aio commerce instance use` saves it, with `source` set to `selector`,
 * `local` or `global`, or `null` when no instance is selected. A saved SaaS instance has the region
 * and environment of its Commerce Cloud Manager record, and its `name` there for display unless it
 * was saved before names were; an instance the selector names has none of these.
 * `aliases` holds its aliases in the organization aio has selected, which needs no login, and
 * `name` its name for messages that name it: the name of the record a tenant id was looked up by,
 * else the name of a saved entry for its base URL, else, for a SaaS instance with no alias, its
 * name in Commerce Cloud Manager. A failed lookup of that last name leaves `name` out.
 * `saved` says whether the instance is saved on this computer: always for a saved instance, and for
 * the selector's when its base URL is the one the `.aio` at `root` selects, the global selection's
 * or an alias's of the organization aio is logged in to. A caller that sends aio's login to the
 * instance relies on it.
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
 * @throws {CommandError} `org-mismatch` with `checkOrg` if the saved instance belongs to another
 * organization than the one aio is logged in to.
 * @throws {CommandError} `org-required` if aio has no organization selected when the hook needs
 * it: for a selector, or to check a saved instance's organization. It is `not-logged-in` instead
 * when aio has no usable login either.
 * @throws {CommandError} `invalid-context` if the saved entry or the aliases are invalid.
 */
export default async function resolve({
  root,
  selector,
  checkOrg = false,
  config,
}: InstanceResolveOptions & { config: Interfaces.Config }) {
  const { session, diagnostics, readOrg } = createHookSession(config);

  if (selector === undefined) {
    const saved = checkOrg
      ? await getInstance(root, readOrg)
      : readSavedInstance(root);

    if (saved === null) {
      return null;
    }

    const orgId = findSelectedOrg();

    const aliases =
      orgId === undefined
        ? []
        : await aliasesOf(saved.baseUrl, async () => orgId);

    return saved.source === "global"
      ? { ...saved, aliases, saved: true }
      : { ...saved, aliases, saved: true, global: readInstanceEntry("global") };
  }

  const ccm = createCommerceCloudManagerClient({ auth: session, diagnostics });

  const selected = await selectorInstance(selector, {
    ccm,
    diagnostics,
    readOrg,
  });

  const instance = parseInstanceUrl(selected.baseUrl);

  const aliases = await aliasesOf(instance.baseUrl, readOrg);

  const entry = savedInstances(root).find(
    ({ baseUrl }) => baseUrl === instance.baseUrl
  );

  const answer = {
    orgId: await readOrg(),
    ...instance,
    aliases,
    source: "selector" as const,
    saved: entry !== undefined || aliases.length > 0,
    global: readInstanceEntry("global"),
  };

  const name =
    selected.name ??
    (entry?.type === "saas" ? entry.name : undefined) ??
    (instance.type === "saas" && aliases.length === 0
      ? await lookUpName(instance.baseUrl, { ccm, diagnostics, readOrg })
      : undefined);

  return name === undefined ? answer : { ...answer, name };
}
