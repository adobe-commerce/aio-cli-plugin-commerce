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

import { normalizeBaseUrl } from "#source/lib/instance/context/url";

describe("instance base URLs", () => {
  it.each([
    "tenant-id",
    "ftp://example.com",
    "http://example.com",
    "https://user:password@example.com",
    "https://example.com/?token=secret",
    "https://example.com/#fragment",
  ])("rejects unsafe or non-base URLs: %s", (value) => {
    expect(() => normalizeBaseUrl(value)).toThrow(/base URL/u);
  });

  it("allows explicit loopback development without dropping path prefixes", () => {
    expect(normalizeBaseUrl("http://127.0.0.1:8080/commerce/")).toBe(
      "http://127.0.0.1:8080/commerce"
    );
  });
});
