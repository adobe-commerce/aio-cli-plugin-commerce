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

import { CANCEL_SYMBOL } from "@clack/prompts";
import { describe, expect, it } from "vite-plus/test";

import { canPrompt, promptValue } from "#source/lib/cli/interaction";

describe("interaction policy", () => {
  it.each([
    [false, false, false, false, false],
    [false, true, false, false, false],
    [true, false, false, false, false],
    [true, true, false, false, true],
    [false, false, true, false, false],
    [false, true, true, false, false],
    [true, false, true, false, false],
    [true, true, true, false, false],
    [false, false, false, true, false],
    [false, true, false, true, false],
    [true, false, false, true, false],
    [true, true, false, true, false],
    [false, false, true, true, false],
    [false, true, true, true, false],
    [true, false, true, true, false],
    [true, true, true, true, false],
  ])(
    "gates stdin=%s stdout=%s json=%s CI=%s",
    (stdin, stdout, json, ci, expected) => {
      expect(canPrompt({ stdin, stdout, json, ci })).toBe(expected);
    }
  );

  it("turns clack cancellation into silent exit 130", () => {
    expect(() => promptValue(CANCEL_SYMBOL)).toThrow(
      expect.objectContaining({
        exitCode: 130,
        message: "",
        hint: "",
      })
    );
  });
});
