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

/** The word people type and read for each Commerce Cloud Manager product. */
export const PRODUCT_WORDS = {
  COMMERCE_AS_A_CLOUD_SERVICE: "saas",
  COMMERCE_OPTIMIZER: "optimizer",
  CATALOG_LITE: "catalog",
} as const satisfies Record<Tenant["product"], string>;

const productWords = new Map<string, string>(Object.entries(PRODUCT_WORDS));

/**
 * The word for a product, such as `saas`. A product this plugin doesn't know is lowercased.
 *
 * @param product - The product as Commerce Cloud Manager names it.
 */
export const productWord = (product: string) =>
  productWords.get(product) ?? product.toLowerCase();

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
 * The word for a state, such as `in-progress` for `IN_PROGRESS`.
 *
 * @param state - The state as Commerce Cloud Manager names it.
 */
export const stateWord = (state: string) =>
  state.toLowerCase().replaceAll("_", "-");
