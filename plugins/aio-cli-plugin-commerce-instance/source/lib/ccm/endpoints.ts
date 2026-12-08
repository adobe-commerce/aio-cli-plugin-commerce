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

import { listingSchema, metadataSchema, tenantSchema } from "#lib/ccm/schema";

import type { KyInstance, Options } from "ky";
import type { CreateInput } from "#lib/ccm/types";

/** Lists the tenants owned by an organization, including pending ones without URLs. */
export const listTenants = async (
  http: KyInstance,
  params: { ownerId: string },
  options?: Options
) => {
  const result = await http
    .get(`tenants/owner/${encodeURIComponent(params.ownerId)}`, options)
    .json(listingSchema);

  if (result.tenants.some((tenant) => tenant.ownerId !== params.ownerId)) {
    throw new CommandError({
      code: "ccm-org-mismatch",
      message:
        "Commerce Cloud Manager returned instances of another organization.",
      possibleCauses: [
        "Does your aio login belong to the organization selected in aio?",
      ],
    });
  }

  return result;
};

/** Reads one owner-scoped tenant and verifies its identity. */
export const getTenant = async (
  http: KyInstance,
  params: { ownerId: string; tenantId: string },
  options?: Options
) => {
  const result = await http
    .get(
      `tenants/${encodeURIComponent(params.tenantId)}/owner/${encodeURIComponent(params.ownerId)}`,
      options
    )
    .json(tenantSchema);

  if (
    result.ownerId !== params.ownerId ||
    result.tenantId !== params.tenantId
  ) {
    throw new CommandError({
      code: "ccm-target-mismatch",
      message:
        "Commerce Cloud Manager returned a different instance or organization.",
      possibleCauses: [
        "Does your aio login belong to the organization selected in aio?",
        "Is the instance this command used the one you meant?",
      ],
    });
  }

  return result;
};

/** Reads the region, product, environment and data-pack compatibility metadata. */
export const getMetadata = async (http: KyInstance, options?: Options) =>
  await http.get("metadata", options).json(metadataSchema);

/** Submits one standalone tenant creation for an organization. */
export const createTenant = async (
  http: KyInstance,
  params: { ownerId: string; input: CreateInput },
  options?: Options
) => {
  const result = await http
    .post(`tenants/owner/${encodeURIComponent(params.ownerId)}`, {
      ...options,
      json: params.input,
    })
    .json(tenantSchema);

  if (result.ownerId !== params.ownerId) {
    throw new CommandError({
      code: "ccm-org-mismatch",
      message:
        "Commerce Cloud Manager created the instance in another organization.",
      hint: "Reconcile the submitted creation before retrying.",
    });
  }

  return result;
};

/** Submits the deletion of one tenant; acceptance does not mean completion. */
export const deleteTenant = async (
  http: KyInstance,
  params: { tenantId: string },
  options?: Options
) => {
  await http.delete(`tenants/${encodeURIComponent(params.tenantId)}`, options);
};
