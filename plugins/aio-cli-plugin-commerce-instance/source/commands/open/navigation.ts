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
import { getCliEnv } from "@adobe/aio-lib-env";

import type { Tenant } from "#lib/commerce-cloud-manager/types";
import { stateWord } from "#lib/commerce-cloud-manager/words";
import { normalizeBaseUrl } from "#lib/instance/context/url";

/** Construct supported Experience Cloud Admin navigation from advertised capability. */
export const adminDestination = (tenant: Tenant) => {
  if (
    tenant.product !== "COMMERCE_AS_A_CLOUD_SERVICE" ||
    tenant.serviceURLs.admin === undefined
  ) {
    throw new CommandError({
      code: "admin-unsupported",
      message: `${tenant.name} doesn't advertise a Commerce Admin.`,
      hint: "Commerce Optimizer instances have none.",
    });
  }

  normalizeBaseUrl(tenant.serviceURLs.admin);

  if (tenant.state !== "READY") {
    throw new CommandError({
      code: "instance-not-ready",
      message: `${tenant.name} is not ready.`,
      rows: [["State", stateWord(tenant.state)]],
      next: [
        {
          label: "Follow it until it is ready",
          command: [
            "aio",
            "commerce",
            "instance",
            "get",
            tenant.tenantId,
            "--follow",
          ],
        },
      ],
    });
  }

  const host =
    getCliEnv() === "stage"
      ? "experience-stage.adobe.com"
      : "experience.adobe.com";

  return `https://${host}/#/@${encodeURIComponent(tenant.ownerId)}/commerce/cloud-service/admin/${encodeURIComponent(tenant.code)}`;
};
