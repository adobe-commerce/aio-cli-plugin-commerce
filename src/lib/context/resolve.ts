import { autocomplete } from "@clack/prompts";

import { CcmClient, tenantBaseUrl } from "#source/lib/ccm/client";
import type { Tenant } from "#source/lib/ccm/types";
import { InstanceError } from "#source/lib/cli/error";
import { promptValue, requirePrompt } from "#source/lib/cli/interaction";
import { getInstance, getOrgId } from "#source/lib/context/instance";
import { isSaasUrl, normalizeBaseUrl } from "#source/lib/context/url";

/** Select an accessible managed instance without ever reusing the saved default. */
export const selectInstance = async (json = false) => {
  const orgId = getOrgId();

  requirePrompt(json, "instance");

  const { tenants } = await new CcmClient().list();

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
    throw new InstanceError(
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
    tenant: await new CcmClient().find(baseUrl),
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
    tenant = await new CcmClient().find(selected.baseUrl);
  }

  return { ...selected, tenant };
};

/** Resolve canonical managed identity for commands that require CCM ownership. */
export const requireTenant = async (
  target: Awaited<ReturnType<typeof resolveInstance>>
) => target.tenant ?? (await new CcmClient().find(target.baseUrl));
