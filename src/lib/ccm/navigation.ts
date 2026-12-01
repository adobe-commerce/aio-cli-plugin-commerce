import { getCliEnv } from "@adobe/aio-lib-env";

import { InstanceError } from "../cli/error.ts";
import { normalizeBaseUrl } from "../context/url.ts";
import type { Tenant } from "./types.ts";

export const adminDestination = (tenant: Tenant) => {
  if (
    tenant.product !== "COMMERCE_AS_A_CLOUD_SERVICE" ||
    tenant.serviceURLs.admin === undefined
  ) {
    throw new InstanceError(
      "ADMIN_UNSUPPORTED",
      "The selected instance does not advertise a Commerce Admin.",
      "Commerce Optimizer and unmanaged PaaS admin navigation are not supported."
    );
  }

  normalizeBaseUrl(tenant.serviceURLs.admin);

  if (tenant.state !== "READY") {
    throw new InstanceError(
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
