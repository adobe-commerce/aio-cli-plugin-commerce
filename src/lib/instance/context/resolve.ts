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

import { autocomplete } from "@clack/prompts";

import { getOrgId, sessionAuth } from "#source/lib/auth/session";
import { CommandError } from "#source/lib/cli/error";
import { promptValue, requirePrompt } from "#source/lib/cli/interaction";
import { createCommerceCloudManagerClient } from "#source/lib/commerce-cloud-manager/api-client";
import type { CommerceCloudManagerClient } from "#source/lib/commerce-cloud-manager/api-client";
import type { Tenant } from "#source/lib/commerce-cloud-manager/types";
import { getInstance } from "#source/lib/instance/context/store";
import {
  isSaasUrl,
  normalizeBaseUrl,
  tenantBaseUrl,
} from "#source/lib/instance/context/url";

const findTenant = async (
  client: CommerceCloudManagerClient,
  baseUrl: string
) => {
  const { tenants } = await client.listTenants({ ownerId: getOrgId() });

  const matches = tenants.filter((tenant) => tenantBaseUrl(tenant) === baseUrl);

  const [tenant] = matches;

  if (matches.length !== 1 || !tenant) {
    throw new CommandError(
      matches.length ? "AMBIGUOUS_INSTANCE" : "INSTANCE_NOT_FOUND",
      "The base URL does not identify exactly one current-org CCM instance.",
      "Use instance list to find an authorized SaaS base URL. CCM does not manage PaaS instances.",
      matches.length ? 1 : 3
    );
  }

  if (tenant.userCanAccess === false) {
    throw new CommandError(
      "INSTANCE_FORBIDDEN",
      "You do not have access to the selected instance.",
      "Ask an organization administrator to assign access."
    );
  }

  if (tenant.state === "DEPROVISIONED") {
    throw new CommandError(
      "INSTANCE_NOT_FOUND",
      "The selected instance has been deprovisioned.",
      "Select an existing instance with aio commerce instance use.",
      3
    );
  }

  return tenant;
};

/** Select an accessible managed instance without ever reusing the saved default. */
export const selectInstance = async (json = false) => {
  const orgId = getOrgId();

  requirePrompt(json, "instance");

  const client = createCommerceCloudManagerClient({ auth: sessionAuth });

  const { tenants } = await client.listTenants({ ownerId: orgId });

  const choices = tenants
    .filter(
      (tenant) =>
        tenant.state !== "DEPROVISIONED" &&
        tenant.userCanAccess !== false &&
        tenantBaseUrl(tenant) !== undefined
    )
    .map((tenant) => ({
      label: `${tenant.name} (${tenant.code})`,
      value: tenantBaseUrl(tenant) ?? "",
    }));

  if (!choices.length) {
    throw new CommandError(
      "NO_SELECTABLE_INSTANCE",
      "No accessible CCM instances have a base URL yet.",
      "Use instance list or pass a PaaS base URL explicitly.",
      3
    );
  }

  const baseUrl = promptValue(
    await autocomplete({
      message: "Select a Commerce instance",
      options: choices,
      output: process.stdout,
    })
  );

  return {
    orgId,
    baseUrl,
    tenant: await findTenant(client, baseUrl),
  };
};

/** Resolve only explicit, global or interactive context, never falling back after a failure. */
export const resolveInstance = async (explicit?: string, json = false) => {
  const orgId = getOrgId();

  const selected =
    explicit === undefined
      ? getInstance()
      : { orgId, baseUrl: normalizeBaseUrl(explicit) };

  if (selected === undefined) {
    return await selectInstance(json);
  }

  let tenant: Tenant | undefined;

  if (isSaasUrl(selected.baseUrl)) {
    tenant = await findTenant(
      createCommerceCloudManagerClient({ auth: sessionAuth }),
      selected.baseUrl
    );
  }

  return { ...selected, tenant };
};

/** Resolve canonical managed identity for commands that require CCM ownership. */
export const requireTenant = async (
  target: Awaited<ReturnType<typeof resolveInstance>>
) =>
  target.tenant ??
  (await findTenant(
    createCommerceCloudManagerClient({ auth: sessionAuth }),
    target.baseUrl
  ));
