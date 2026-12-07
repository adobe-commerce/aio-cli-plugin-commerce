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

import { stateWord } from "#lib/commerce-cloud-manager/words";
import { followStep } from "#lib/instance/next";

import type { Tenant } from "#lib/commerce-cloud-manager/types";

/** The Experience Cloud URL of a ready instance's Commerce Admin. */
export const adminDestination = (tenant: Tenant) => {
  if (tenant.product !== "COMMERCE_AS_A_CLOUD_SERVICE") {
    throw new CommandError({
      code: "admin-unsupported",
      message: `${tenant.name} has no Commerce Admin.`,
      hint: "Only Adobe Commerce as a Cloud Service instances have one.",
    });
  }

  if (tenant.state !== "READY") {
    const { label, command } = followStep(tenant, "ready");

    throw new CommandError({
      code: "instance-not-ready",
      message: `${tenant.name} is not ready.`,
      rows: [["State", stateWord(tenant.state)]],
      next: [{ label, command: ["aio", ...command] }],
    });
  }

  const host =
    getCliEnv() === "stage"
      ? "experience-stage.adobe.com"
      : "experience.adobe.com";

  return `https://${host}/#/@${encodeURIComponent(tenant.ownerId)}/commerce/cloud-service/admin/${encodeURIComponent(tenant.code)}`;
};
