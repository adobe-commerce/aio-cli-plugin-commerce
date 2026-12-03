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

import * as v from "valibot";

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

// Checked by shape, not with `instanceof`, so a set or an error from another realm also counts.
const brandSetSchema = v.object({ has: v.function() });

const isError = (value: unknown): value is Error =>
  Object.prototype.toString.call(value) === "[object Error]";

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

  return v.is(brandSetSchema, brands) && brands.has(brand) === true;
};
