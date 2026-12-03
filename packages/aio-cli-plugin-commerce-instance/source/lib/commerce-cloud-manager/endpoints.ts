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

import { CommandError } from "@aio-cli-plugin-commerce/common/errors";
import type { Options } from "ky";

import type { CommerceCloudManagerHttpClient } from "#lib/commerce-cloud-manager/http-client";
import {
  listingSchema,
  metadataSchema,
  tenantSchema,
} from "#lib/commerce-cloud-manager/schema";
import type { CreateInput } from "#lib/commerce-cloud-manager/types";

/** Lists the tenants owned by an organization, including pending ones without URLs. */
export const listTenants = async (
  httpClient: CommerceCloudManagerHttpClient,
  params: { ownerId: string; product?: string; state?: string },
  options?: Options
) => {
  const searchParams = new URLSearchParams();

  if (params.product !== undefined) {
    searchParams.set("product", params.product);
  }

  if (params.state !== undefined) {
    searchParams.set("state", params.state);
  }

  const result = await httpClient
    .get(`tenants/owner/${encodeURIComponent(params.ownerId)}`, {
      ...options,
      searchParams,
    })
    .json(listingSchema);

  if (result.tenants.some((tenant) => tenant.ownerId !== params.ownerId)) {
    throw new CommandError({
      code: "ccm-org-mismatch",
      message: "CCM returned resources for another organization.",
      hint: "Verify your aio login and Console organization.",
    });
  }

  return result;
};

/** Reads one owner-scoped tenant and verifies its identity. */
export const getTenant = async (
  httpClient: CommerceCloudManagerHttpClient,
  params: { ownerId: string; tenantId: string },
  options?: Options
) => {
  const result = await httpClient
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
      message: "CCM returned a different instance or organization.",
      hint: "Verify your aio login and selected instance.",
    });
  }

  return result;
};

/** Reads the region, product, environment and data-pack compatibility metadata. */
export const getMetadata = async (
  httpClient: CommerceCloudManagerHttpClient,
  options?: Options
) => await httpClient.get("metadata", options).json(metadataSchema);

/** Submits one standalone tenant creation for an organization. */
export const createTenant = async (
  httpClient: CommerceCloudManagerHttpClient,
  params: { ownerId: string; input: CreateInput },
  options?: Options
) => {
  const result = await httpClient
    .post(`tenants/owner/${encodeURIComponent(params.ownerId)}`, {
      ...options,
      json: params.input,
    })
    .json(tenantSchema);

  if (result.ownerId !== params.ownerId) {
    throw new CommandError({
      code: "ccm-org-mismatch",
      message: "CCM returned a created resource for another organization.",
      hint: "Reconcile the submitted creation before retrying.",
    });
  }

  return result;
};

/** Submits the deletion of one tenant; acceptance does not mean completion. */
export const deleteTenant = async (
  httpClient: CommerceCloudManagerHttpClient,
  params: { tenantId: string },
  options?: Options
) => {
  await httpClient.delete(
    `tenants/${encodeURIComponent(params.tenantId)}`,
    options
  );
};
