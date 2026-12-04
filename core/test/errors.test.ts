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

import { runInNewContext } from "node:vm";

import { describe, expect, it, vi } from "vite-plus/test";

import { CommandError, toCommandError } from "#errors";

const issues = ["Invalid input", "└── name: expected a string"].join("\n");

/**
 * lib-core's CommerceSdkValidationError, as a project's own copy of lib-core throws it, with the
 * brands of its class chain.
 */
const validationError = (name: string, brands: string[]) => {
  const error = Object.assign(new Error("Invalid input"), {
    name,
    display: () => issues,
  });

  Object.defineProperty(
    error,
    Symbol.for("@adobe/aio-commerce-sdk/error-brands"),
    {
      value: new Set(brands.map((brand) => Symbol.for(brand))),
    }
  );

  return error;
};

describe("command errors", () => {
  it("recognizes a command error from another copy of this package", async () => {
    vi.resetModules();

    const other = await import("#errors");

    const error = new other.CommandError({
      code: "thing-missing",
      message: "No thing t-1.",
    });

    expect(other.CommandError).not.toBe(CommandError);

    expect(error).toBeInstanceOf(CommandError);

    expect(toCommandError(new Error("wrapped", { cause: error }))).toBe(error);
  });

  it.each([
    [
      "an error from another realm",
      runInNewContext(
        [
          "const error = new Error('No thing t-1.');",
          "Object.defineProperty(error, Symbol.for('@adobe/aio-commerce-sdk/error-brands'), {",
          "  value: new Set([Symbol.for('@adobe/aio-commerce-sdk/CommandError')]),",
          "});",
          "error;",
        ].join("\n")
      ),
      true,
    ],
    [
      "a plain object",
      {
        [Symbol.for("@adobe/aio-commerce-sdk/error-brands")]: new Set([
          Symbol.for("@adobe/aio-commerce-sdk/CommandError"),
        ]),
      },
      false,
    ],
  ])(
    "matches instanceof CommandError by its brands for %s only if it is an error",
    (_case, value, expected) => {
      expect(value instanceof CommandError).toBe(expected);
    }
  );

  it("builds a command error for a constructor outside its class chain", () => {
    // A `new.target` that doesn't extend CommandError.
    class Other {
      readonly kind = "other";
    }

    const error = Reflect.construct(
      CommandError,
      [{ code: "thing-missing", message: "No thing t-1." }],
      Other
    );

    expect(error).toMatchObject({ code: "thing-missing" });
  });

  it("reports a lib-core validation error, whose class a bundler renamed, with its list of issues", () => {
    const error = validationError("CommerceSdkValidationError$1", [
      "@adobe/aio-commerce-sdk/CommerceSdkErrorBase",
      "@adobe/aio-commerce-sdk/CommerceSdkValidationError",
    ]);

    expect(toCommandError(error)).toMatchObject({
      code: "unexpected-error",
      message: issues,
    });
  });
});
