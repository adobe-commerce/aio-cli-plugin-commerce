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
 * The key of the instance property that holds the brands of an error's class chain, as the
 * Commerce SDK's errors set it. A brand identifies a class across copies of its code.
 */
export const ERROR_BRANDS: unique symbol = Symbol.for(
  "@adobe/aio-commerce-sdk/error-brands"
);

/**
 * Whether an error carries a brand: its class, or a class it extends, declares it, in any copy of
 * that class's code.
 *
 * @param error - The error.
 * @param brand - The brand of the class.
 */
export const hasBrand = (error: Error, brand: symbol) =>
  ERROR_BRANDS in error &&
  error[ERROR_BRANDS] instanceof Set &&
  error[ERROR_BRANDS].has(brand);
