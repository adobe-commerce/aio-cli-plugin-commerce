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

import config from "@adobe/aio-lib-core-config";
import { describe, expect, it, vi } from "vite-plus/test";

import { getOrgId } from "#lib/auth/session";
import {
  clearInstance,
  getInstance,
  readInstance,
  setInstance,
} from "#lib/instance/context/store";

describe("global instance context", () => {
  it("persists a normalized base URL across config reloads without changing Console", () => {
    setInstance("https://store.example.com/path/");

    config.reload();

    expect(getInstance()).toStrictEqual({
      orgId: "org@AdobeOrg",
      baseUrl: "https://store.example.com/path",
      type: "paas",
      tenantId: null,
      region: null,
      environment: null,
    });

    expect(getOrgId()).toBe("org@AdobeOrg");

    clearInstance();

    expect(getInstance()).toBeUndefined();
  });

  it("ignores matching environment overrides when reading the stored global default", () => {
    setInstance("https://original.example.com");

    vi.stubEnv("AIO_COMMERCE_INSTANCE_BASEURL", "https://override.example.com");

    config.reload();

    expect(getInstance()?.baseUrl).toBe("https://original.example.com");

    vi.stubEnv("AIO_COMMERCE_INSTANCE_BASEURL", undefined);

    config.reload();
  });

  it.each([
    { baseUrl: "https://example.com" },
    // Saved before the instance type and the SaaS fields were saved.
    { orgId: "org@AdobeOrg", baseUrl: "https://example.com" },
    {
      orgId: "org@AdobeOrg",
      baseUrl: "https://na1.api.commerce.adobe.com/tenant-code",
      type: "saas",
    },
  ])(
    "rejects saved context with missing fields rather than selecting something else: %o",
    (saved) => {
      config.set("commerce.instance", saved);

      expect(readInstance).toThrow(
        expect.objectContaining({ code: "invalid-context" })
      );
    }
  );
});
