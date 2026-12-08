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

import { productWord, wordOf } from "#lib/commerce-cloud-manager/words";

import type { Availability, Metadata } from "#lib/commerce-cloud-manager/types";

const availabilityWords = ({ products, environments }: Availability) => ({
  products: products.map((product) => productWord(product)),
  environments: environments.map((environment) => wordOf(environment)),
});

/**
 * What the organization can create, with regions, products, environments and cloud providers in
 * the words people type and read. Data packs keep their codes.
 *
 * @param metadata - The metadata as Commerce Cloud Manager returned it.
 */
export const metadataWords = (metadata: Metadata) => ({
  regions: metadata.regions.map((region) => ({
    code: wordOf(region.code),
    ...availabilityWords(region),
    cloudProviders: region.cloudProviders.map((cloudProvider) => ({
      code: wordOf(cloudProvider.code),
      ...availabilityWords(cloudProvider),
    })),
  })),
  availableDataPacks: metadata.availableDataPacks.map((dataPack) => ({
    code: dataPack.code,
    ...availabilityWords(dataPack),
  })),
});

/**
 * Whether a region, cloud provider or data pack is available for a product in an environment.
 *
 * @param entry - The region, cloud provider or data pack.
 * @param product - The product, in the same words as `entry`.
 * @param environment - The environment, in the same words as `entry`.
 */
export const offers = (
  entry: Availability,
  product: string,
  environment: string
) =>
  entry.products.includes(product) && entry.environments.includes(environment);
