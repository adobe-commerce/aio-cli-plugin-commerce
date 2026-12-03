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

import { describe, expect, it } from "vite-plus/test";

import { toCommandError } from "#errors";

describe("command errors", () => {
  it("reports a validation error of another lib-core copy with its list of issues", () => {
    const issues = ["Invalid input", "└── name: expected a string"].join("\n");

    // lib-core's CommerceSdkValidationError, as a project's own copy of lib-core throws it.
    const error = Object.assign(new Error("Invalid input"), {
      name: "CommerceSdkValidationError",
      display: () => issues,
    });

    expect(toCommandError(error)).toMatchObject({
      code: "unexpected-error",
      message: issues,
    });
  });
});
