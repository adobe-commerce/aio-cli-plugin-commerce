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
  CommandError,
  EXIT_CODES,
} from "@aio-cli-plugin-commerce/common/errors";
import {
  answerOrExit,
  requireInput,
} from "@aio-cli-plugin-commerce/common/prompts";
import { autocomplete } from "@clack/prompts";

import { getOrgId } from "#lib/auth/session";
import type { Session } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import type { CommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import type { Tenant } from "#lib/commerce-cloud-manager/types";
import { getInstance } from "#lib/instance/context/store";
import {
  isSaasUrl,
  normalizeBaseUrl,
  tenantBaseUrl,
} from "#lib/instance/context/url";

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
      exitCode: matches.length ? 1 : 3,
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
      exitCode: EXIT_CODES.NOT_FOUND,
    });
  }

  return tenant;
};

/** Select an accessible managed instance without ever reusing the saved default. */
export const selectInstance = async (session: Session) => {
  const orgId = getOrgId();

  requireInput(session.prompts, "instance");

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
      exitCode: EXIT_CODES.NOT_FOUND,
    });
  }

  const baseUrl = answerOrExit(
    await autocomplete({
      message: "Select a Commerce instance",
      options: choices,
      input: session.prompts.output.stdin,
      output: session.prompts.output.stdout,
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
  session: Session
) => {
  const orgId = getOrgId();

  const selected =
    explicit === undefined
      ? getInstance()
      : { orgId, baseUrl: normalizeBaseUrl(explicit) };

  if (selected === undefined) {
    return await selectInstance(session);
  }

  let tenant: Tenant | undefined;

  if (isSaasUrl(selected.baseUrl)) {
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
