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

import type { Tenant } from "#lib/ccm/types";

/**
 * The word people type for each Commerce Cloud Manager product that has one. Human output shows the
 * word in capitals as the product's short name.
 */
export const PRODUCT_WORDS = {
  COMMERCE_AS_A_CLOUD_SERVICE: "accs",
  COMMERCE_OPTIMIZER: "aco",
} as const satisfies Partial<Record<Tenant["product"], string>>;

/** The word for a product, such as `accs`. */
export type ProductWord = (typeof PRODUCT_WORDS)[keyof typeof PRODUCT_WORDS];

const productWords = new Map<string, ProductWord>(
  Object.entries(PRODUCT_WORDS)
);

/**
 * The word for a product, such as `accs`. A product without a word, such as `CATALOG_LITE`, keeps
 * the name Commerce Cloud Manager gives it.
 *
 * @param product - The product as Commerce Cloud Manager names it.
 */
export const toProductWord = (product: string) =>
  productWords.get(product) ?? product;

/**
 * The short name human output shows for a product, such as `ACCS`. A product without one, such
 * as `CATALOG_LITE`, keeps the name Commerce Cloud Manager gives it.
 *
 * @param product - The product as Commerce Cloud Manager names it.
 */
export const toProductName = (product: string) =>
  productWords.get(product)?.toUpperCase() ?? product;

/** The states Commerce Cloud Manager reports, in the words people type. */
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
 * The word people type for a Commerce Cloud Manager value, such as `in-progress` for the state
 * `IN_PROGRESS` or `na` for the region `NA`.
 *
 * @param value - The value as Commerce Cloud Manager names it.
 */
export const toWord = (value: string) =>
  value.toLowerCase().replaceAll("_", "-");

/**
 * An instance as Commerce Cloud Manager returned it, with its `type` named `environment`.
 *
 * @param tenant - The instance's Commerce Cloud Manager record.
 */
export const toInstance = ({ type, ...tenant }: Tenant) => ({
  ...tenant,
  environment: type,
});
