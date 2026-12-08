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

import { getExperienceHost, getStudioUrl } from "#lib/instance/context/url";
import { requireReady } from "#lib/instance/lifecycle/wait";

import type { Tenant } from "#lib/commerce-cloud-manager/types";

/**
 * The URL `open` opens for a ready instance. It is the Experience Cloud URL of its Commerce Admin,
 * or the Optimizer Studio of an Adobe Commerce Optimizer or catalog instance.
 *
 * @param tenant - The instance's Commerce Cloud Manager record.
 *
 * @throws {CommandError} `instance-not-ready` if the instance is not ready.
 */
export const adminDestination = (tenant: Tenant) => {
  requireReady(tenant);

  return tenant.product === "COMMERCE_AS_A_CLOUD_SERVICE"
    ? `https://${getExperienceHost()}/#/@${encodeURIComponent(tenant.ownerId)}/commerce/cloud-service/admin/${encodeURIComponent(tenant.code)}`
    : getStudioUrl(tenant);
};
