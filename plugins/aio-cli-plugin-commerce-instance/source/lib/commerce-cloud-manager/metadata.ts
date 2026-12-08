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

import type { Availability } from "#lib/commerce-cloud-manager/types";

/**
 * Whether a region, cloud provider or data pack is available for a product in an environment.
 *
 * @param entry - The region, cloud provider or data pack.
 * @param product - The product, as Commerce Cloud Manager names it.
 * @param environment - The environment, as Commerce Cloud Manager names it.
 */
export const offers = (
  entry: Availability,
  product: string,
  environment: string
) =>
  entry.products.includes(product) && entry.environments.includes(environment);
