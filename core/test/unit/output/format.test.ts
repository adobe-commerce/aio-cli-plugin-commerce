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

import { formatInstance } from "@adobe/aio-cli-lib-commerce/output";
import { describe, expect, it } from "vite-plus/test";

describe(formatInstance, () => {
  const saas = "https://na1.api.commerce.adobe.com/T3n4ntCode";

  const paas = "https://shop.example.com";

  it.each([
    [
      "its first alias, with its tenant id",
      {
        baseUrl: saas,
        tenantId: "T3n4ntCode",
        name: "Example Store",
        aliases: ["staging", "stage"],
      },
      "staging (T3n4ntCode)",
    ],
    [
      "its alias, with its base URL",
      { baseUrl: paas, aliases: ["shop"] },
      "shop (https://shop.example.com)",
    ],
    [
      "its name, with its tenant id",
      { baseUrl: saas, tenantId: "T3n4ntCode", name: "Example Store" },
      "Example Store (T3n4ntCode)",
    ],
    ["its base URL alone", { baseUrl: paas }, "https://shop.example.com"],
  ])("names an instance by %s", (_case, instance, named) => {
    expect(formatInstance(instance)).toBe(named);
  });
});
