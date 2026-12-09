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

import { formatInstance } from "@adobe/aio-cli-lib-commerce/output";

import { toProductName } from "#lib/ccm/words";
import { aliasesOf } from "#lib/instance/context/aliases";
import { instanceUrls } from "#lib/instance/context/url";

import type { Row } from "@adobe/aio-cli-lib-commerce/output";
import type { Tenant } from "#lib/ccm/types";

/**
 * A URL as a value that links where the terminal shows hyperlinks, or `none` without one.
 *
 * @param url - The URL, or null.
 * @param href - Where it links to, the URL itself when it is left out or null.
 */
export const linkUrl = (url: string | null, href?: string | null) =>
  url === null ? "none" : { text: url, href: href ?? url };

/**
 * How a message names an instance: its alias, else its name, with its tenant id, as core's
 * `formatInstance` does.
 *
 * @param tenant - The instance as CCM returned it.
 * @param readOrg - Reads the organization aio has selected, whose aliases count.
 */
export const nameTenant = async (
  tenant: Tenant,
  readOrg: () => Promise<string>
) => {
  const { baseUrl } = instanceUrls(tenant);

  // A record always has a name, so its base URL, null before the instance is ready, never shows.
  return formatInstance({
    baseUrl: baseUrl ?? tenant.code,
    tenantId: tenant.code,
    name: tenant.name,
    aliases: await aliasesOf(baseUrl, readOrg),
  });
};

/**
 * The rows people read about an instance.
 *
 * @param tenant - The instance as CCM returned it.
 */
export const instanceRows = (tenant: Tenant) => {
  const rows: Row[] = [
    ["Name", tenant.name],
    ["ID", tenant.tenantId],
    ["State", tenant.state],
    ["Product", toProductName(tenant.product)],
    ["Base URL", linkUrl(instanceUrls(tenant).baseUrl)],
  ];

  return rows;
};

/**
 * The instance document of `--json`: Commerce Cloud Manager's id as `id`, the tenant id that the
 * commands take as `tenantId`, and the facts and URLs people use, chosen by name. Values are as
 * Commerce Cloud Manager sends them, with its `type` named `environment`.
 *
 * @param tenant - The instance as CCM returned it.
 */
export const toInstance = (tenant: Tenant) => ({
  id: tenant.tenantId,
  tenantId: tenant.code,
  name: tenant.name,
  state: tenant.state,
  product: tenant.product,
  environment: tenant.type,
  region: tenant.region,
  ...instanceUrls(tenant),
});
