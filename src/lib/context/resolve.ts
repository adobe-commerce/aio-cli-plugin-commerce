import { select } from "@inquirer/prompts";

import { CcmClient, tenantBaseUrl } from "../ccm/client.ts";
import type { Tenant } from "../ccm/types.ts";
import { InstanceError } from "../cli/error.ts";
import { getInstance, getOrgId } from "./instance.ts";
import { isSaasUrl, normalizeBaseUrl } from "./url.ts";

export const selectInstance = async () => {
  const orgId = getOrgId();

  if (!process.stdin.isTTY) {
    throw new InstanceError(
      "INSTANCE_REQUIRED",
      "An instance base URL is required in a non-interactive session.",
      "Pass --instance <base-url> or set a default with aio commerce instance use.",
      2
    );
  }

  const { tenants } = await new CcmClient().list();

  const choices = tenants
    .filter(
      (tenant) =>
        tenant.state !== "DEPROVISIONED" &&
        tenant.userCanAccess !== false &&
        tenantBaseUrl(tenant) !== undefined
    )
    .map((tenant) => ({
      name: `${tenant.name} (${tenant.code})`,
      value: tenantBaseUrl(tenant) ?? "",
    }));

  if (!choices.length) {
    throw new InstanceError(
      "NO_SELECTABLE_INSTANCE",
      "No accessible CCM instances have a base URL yet.",
      "Use instance list or pass a PaaS base URL explicitly.",
      3
    );
  }

  return {
    orgId,
    baseUrl: await select(
      { message: "Select a Commerce instance", choices },
      { output: process.stderr }
    ),
  };
};

export const resolveInstance = async (explicit?: string) => {
  const orgId = getOrgId();

  const selected =
    explicit === undefined
      ? (getInstance() ?? (await selectInstance()))
      : { orgId, baseUrl: normalizeBaseUrl(explicit) };

  let tenant: Tenant | undefined;

  if (isSaasUrl(selected.baseUrl)) {
    tenant = await new CcmClient().find(selected.baseUrl);
  }

  return { ...selected, tenant };
};

export const requireTenant = async (
  target: Awaited<ReturnType<typeof resolveInstance>>
) => target.tenant ?? (await new CcmClient().find(target.baseUrl));
