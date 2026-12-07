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

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import type { Output } from "@adobe/aio-cli-lib-commerce/output";
import { autocomplete } from "@clack/prompts";

import { getOrgId } from "#lib/auth/session";
import type { Session } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import type { CommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import type { Tenant } from "#lib/commerce-cloud-manager/types";
import { getInstance } from "#lib/instance/context/store";
import { parseInstanceUrl, tenantBaseUrl } from "#lib/instance/context/url";

const findTenant = async (
  client: CommerceCloudManagerClient,
  baseUrl: string
) => {
  const { tenants } = await client.listTenants({ ownerId: getOrgId() });

  const matches = tenants.filter((tenant) => tenantBaseUrl(tenant) === baseUrl);

  const [tenant] = matches;

  if (matches.length !== 1 || !tenant) {
    throw new CommandError({
      code: matches.length ? "ambiguous-instance" : "instance-not-found",
      message:
        "The base URL does not identify exactly one current-org CCM instance.",
      hint: "Use instance list to find an authorized SaaS base URL. CCM does not manage PaaS instances.",
      exit: matches.length > 0 ? "failed" : "not-found",
    });
  }

  if (tenant.userCanAccess === false) {
    throw new CommandError({
      code: "instance-forbidden",
      message: "You do not have access to the selected instance.",
      hint: "Ask an organization administrator to assign access.",
    });
  }

  if (tenant.state === "DEPROVISIONED") {
    throw new CommandError({
      code: "instance-not-found",
      message: "The selected instance has been deprovisioned.",
      hint: "Select an existing instance with aio commerce instance use.",
      exit: "not-found",
    });
  }

  return tenant;
};

/** Select an accessible managed instance without ever reusing the saved default. */
export const selectInstance = async (session: Session, output: Output) => {
  const orgId = getOrgId();

  output.requireInputs({ instance: undefined });

  const client = createCommerceCloudManagerClient({ auth: session });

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
    throw new CommandError({
      code: "no-selectable-instance",
      message: "No accessible CCM instances have a base URL yet.",
      hint: "Use instance list or pass a PaaS base URL explicitly.",
      exit: "not-found",
    });
  }

  const baseUrl = await output.ask(
    "instance",
    async (io) =>
      await autocomplete({
        ...io,
        message: "Select a Commerce instance",
        options: choices,
      })
  );

  return {
    orgId,
    baseUrl,
    tenant: await findTenant(client, baseUrl),
  };
};

/** Resolve only explicit, global or interactive context, never falling back after a failure. */
export const resolveInstance = async (
  explicit: string | undefined,
  session: Session,
  output: Output
) => {
  const orgId = getOrgId();

  const selected =
    explicit === undefined
      ? getInstance()
      : { orgId, ...parseInstanceUrl(explicit) };

  if (selected === undefined) {
    return await selectInstance(session, output);
  }

  let tenant: Tenant | undefined;

  if (selected.type === "saas") {
    tenant = await findTenant(
      createCommerceCloudManagerClient({ auth: session }),
      selected.baseUrl
    );
  }

  return { ...selected, tenant };
};

/** Resolve canonical managed identity for commands that require CCM ownership. */
export const requireTenant = async (
  target: Awaited<ReturnType<typeof resolveInstance>>,
  session: Session
) =>
  target.tenant ??
  (await findTenant(
    createCommerceCloudManagerClient({ auth: session }),
    target.baseUrl
  ));
