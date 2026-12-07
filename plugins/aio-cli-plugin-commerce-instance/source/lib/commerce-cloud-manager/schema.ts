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
  array,
  boolean,
  looseObject,
  nullish,
  number,
  optional,
  picklist,
  string,
} from "valibot";

/** Validate required public tenant fields while keeping the other fields as CCM sent them. */
export const tenantSchema = looseObject({
  tenantId: string(),
  ownerId: string(),
  name: string(),
  code: string(),
  // CCM has no cell code for some old instances.
  cellCode: nullish(string()),
  state: string(),
  product: picklist([
    "COMMERCE_AS_A_CLOUD_SERVICE",
    "COMMERCE_OPTIMIZER",
    "CATALOG_LITE",
  ]),
  // SANDBOX or PRODUCTION. Any other value is kept, so an environment CCM adds later still reads.
  type: string(),
  region: string(),
  cloudProvider: string(),
  userCanAccess: optional(boolean()),
  userCanAdminister: optional(boolean()),
  projectCode: nullish(string()),
  // CCM sends no service URLs until the instance is ready.
  serviceURLs: nullish(
    looseObject({
      rest: optional(string()),
      graphQL: optional(string()),
      admin: optional(string()),
      catalog: optional(string()),
      commerceOptimizerStudio: optional(string()),
    }),
    {}
  ),
});

const creditSchema = looseObject({
  product: string(),
  environment: string(),
  used: number(),
  total: number(),
});

/**
 * Validate the owner-scoped collection, including pending instances, and the organization's
 * credits by product and environment when CCM sends them.
 */
export const listingSchema = looseObject({
  tenants: array(tenantSchema),
  credits: nullish(array(creditSchema)),
});

const availabilitySchema = looseObject({
  code: string(),
  products: array(string()),
  environments: array(string()),
});

const regionSchema = looseObject({
  ...availabilitySchema.entries,
  cloudProviders: array(availabilitySchema),
});

/** Validate product, environment, region, cloud provider and data-pack compatibility metadata. */
export const metadataSchema = looseObject({
  regions: array(regionSchema),
  availableDataPacks: array(availabilitySchema),
});
