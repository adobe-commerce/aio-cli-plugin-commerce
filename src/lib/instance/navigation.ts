import { getCliEnv } from "@adobe/aio-lib-env";

import { CommandError } from "#source/lib/cli/error";
import type { Tenant } from "#source/lib/commerce-cloud-manager/types";
import { normalizeBaseUrl } from "#source/lib/instance/context/url";

/** Construct supported Experience Cloud Admin navigation from advertised capability. */
export const adminDestination = (tenant: Tenant) => {
  if (
    tenant.product !== "COMMERCE_AS_A_CLOUD_SERVICE" ||
    tenant.serviceURLs.admin === undefined
  ) {
    throw new CommandError(
      "ADMIN_UNSUPPORTED",
      "The selected instance does not advertise a Commerce Admin.",
      "Commerce Optimizer and unmanaged PaaS admin navigation are not supported."
    );
  }

  normalizeBaseUrl(tenant.serviceURLs.admin);

  if (tenant.state !== "READY") {
    throw new CommandError(
      "INSTANCE_NOT_READY",
      "The selected instance is not ready.",
      "Inspect instance get before opening its Admin.",
      4
    );
  }

  const host =
    getCliEnv() === "stage"
      ? "experience-stage.adobe.com"
      : "experience.adobe.com";

  return `https://${host}/#/@${encodeURIComponent(tenant.ownerId)}/commerce/cloud-service/admin/${encodeURIComponent(tenant.code)}`;
};
