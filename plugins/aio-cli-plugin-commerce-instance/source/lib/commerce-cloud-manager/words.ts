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

import type { Tenant } from "#lib/commerce-cloud-manager/types";

/** The word people type and read for each Commerce Cloud Manager product that has its own. */
export const PRODUCT_WORDS = {
  COMMERCE_AS_A_CLOUD_SERVICE: "accs",
  COMMERCE_OPTIMIZER: "aco",
} as const satisfies Partial<Record<Tenant["product"], string>>;

const productWords = new Map<string, string>(Object.entries(PRODUCT_WORDS));

/**
 * The word people type and read for a Commerce Cloud Manager value, such as `in-progress` for the
 * state `IN_PROGRESS` or `na` for the region `NA`.
 *
 * @param value - The value as Commerce Cloud Manager names it.
 */
export const toWord = (value: string) =>
  value.toLowerCase().replaceAll("_", "-");

/**
 * The word for a product, such as `accs`. A product without its own word, such as `CATALOG_LITE`,
 * reads as {@link toWord} makes it.
 *
 * @param product - The product as Commerce Cloud Manager names it.
 */
export const productWord = (product: string) =>
  productWords.get(product) ?? toWord(product);

/** The states Commerce Cloud Manager reports, in the words people type and read. */
export const STATES = [
  "not-ready",
  "in-progress",
  "provisioned",
  "ready",
  "deprovision-in-progress",
  "deprovisioned",
  "error",
] as const;

/**
 * An instance as Commerce Cloud Manager returned it, with its state, product, environment, region
 * and cloud provider in the words people type and read. Its `type` is named `environment`.
 *
 * @param tenant - The instance's Commerce Cloud Manager record.
 */
export const toTenantWords = ({ type, ...tenant }: Tenant) => ({
  ...tenant,
  state: toWord(tenant.state),
  product: productWord(tenant.product),
  environment: toWord(type),
  region: toWord(tenant.region),
  cloudProvider: toWord(tenant.cloudProvider),
});
