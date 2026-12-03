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

import { hasBrand } from "#brands";

// Each project carries its own copy of `@adobe/aio-commerce-lib-core`, so its validation errors are
// matched by brand, not by class. A lib-core without brands is below the plugins' version floors.
const VALIDATION_ERROR_BRAND = Symbol.for(
  "@adobe/aio-commerce-sdk/CommerceSdkValidationError"
);

const isValidationError = (
  error: Error
): error is Error & { display: () => string } =>
  hasBrand(error, VALIDATION_ERROR_BRAND) &&
  "display" in error &&
  typeof error.display === "function";

/**
 * The text of anything thrown: an error's message, or the list of issues of a validation error of
 * `@adobe/aio-commerce-lib-core`.
 *
 * @param error - What was thrown.
 */
// oxlint-disable-next-line anti-slop/no-unknown-parameters -- It takes whatever a `catch` caught.
export const stringifyError = (error: unknown) => {
  if (!(error instanceof Error)) {
    return String(error);
  }

  return isValidationError(error) ? error.display() : error.message;
};
