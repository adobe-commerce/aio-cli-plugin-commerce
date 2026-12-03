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

/**
 * The key of the static property that holds a class's own brand, as the Commerce SDK's errors
 * declare it. A brand identifies a class across copies of its code.
 */
export const ERROR_BRAND: unique symbol = Symbol.for(
  "@adobe/aio-commerce-sdk/error-brand"
);

/** The key of the instance property that holds the brands of an error's class chain. */
export const ERROR_BRANDS: unique symbol = Symbol.for(
  "@adobe/aio-commerce-sdk/error-brands"
);

// Read by shape, not with `instanceof`, so an error from another realm also counts.
const isError = (value: unknown): value is Error =>
  Object.prototype.toString.call(value) === "[object Error]";

const isBrandSet = (
  value: unknown
): value is { has: (brand: symbol) => boolean } =>
  // oxlint-disable-next-line anti-slop/no-runtime-typeof -- A set of brands from any realm or copy.
  typeof value === "object" &&
  value !== null &&
  "has" in value &&
  typeof value.has === "function";

/**
 * Whether a value is an error that carries a brand: its class, or a class it extends, declares
 * it, in any copy of that class's code or any realm.
 *
 * @param value - The value, such as the one on the left of `instanceof`.
 * @param brand - The brand of the class.
 */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- `instanceof` passes any value.
export const hasBrand = (value: unknown, brand: symbol) => {
  if (!(isError(value) && ERROR_BRANDS in value)) {
    return false;
  }

  const brands = value[ERROR_BRANDS];

  return isBrandSet(brands) && brands.has(brand);
};
