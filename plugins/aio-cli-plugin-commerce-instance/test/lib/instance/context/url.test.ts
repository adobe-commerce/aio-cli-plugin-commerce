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

import { normalizeBaseUrl, parseInstanceUrl } from "#lib/instance/context/url";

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

describe("instance URL parsing", () => {
  it.each([
    {
      value: "https://na1.api.commerce.adobe.com/AbC123",
      expected: {
        baseUrl: "https://na1.api.commerce.adobe.com/AbC123",
        type: "saas",
        tenantId: "AbC123",
        region: "na1",
        environment: "prod",
      },
    },
    {
      value: "https://na1-qa.api.commerce.adobe.com/tenant-1",
      expected: {
        baseUrl: "https://na1-qa.api.commerce.adobe.com/tenant-1",
        type: "saas",
        tenantId: "tenant-1",
        region: "na1",
        environment: "qa",
      },
    },
    {
      value: "https://eu1-stage.api.commerce.adobe.com/tenant-1",
      expected: {
        baseUrl: "https://eu1-stage.api.commerce.adobe.com/tenant-1",
        type: "saas",
        tenantId: "tenant-1",
        region: "eu1",
        environment: "stage",
      },
    },
    {
      value: "https://na1-sandbox.api.commerce.adobe.com/tenant-1/",
      expected: {
        baseUrl: "https://na1-sandbox.api.commerce.adobe.com/tenant-1",
        type: "saas",
        tenantId: "tenant-1",
        region: "na1",
        environment: "sandbox",
      },
    },
    {
      value: "https://shop.example.com/store/",
      expected: {
        baseUrl: "https://shop.example.com/store",
        type: "paas",
        tenantId: null,
        region: null,
        environment: null,
      },
    },
    {
      value: "https://api.commerce.adobe.com.example.com/tenant-1",
      expected: {
        baseUrl: "https://api.commerce.adobe.com.example.com/tenant-1",
        type: "paas",
        tenantId: null,
        region: null,
        environment: null,
      },
    },
  ])("reads $value", ({ value, expected }) => {
    expect(parseInstanceUrl(value)).toStrictEqual(expected);
  });

  it.each([
    ["https://api.commerce.adobe.com/tenant-1", "invalid-saas-host"],
    ["https://ccm.api.commerce.adobe.com/tenant-1", "invalid-saas-host"],
    ["https://ccm-stage.api.commerce.adobe.com/tenant-1", "invalid-saas-host"],
    ["https://na1-dev.api.commerce.adobe.com/tenant-1", "invalid-saas-host"],
    ["https://shop.na1.api.commerce.adobe.com/tenant-1", "invalid-saas-host"],
    ["https://na1.api.commerce.adobe.com", "invalid-saas-tenant"],
    ["https://na1.api.commerce.adobe.com/", "invalid-saas-tenant"],
    [
      "https://na1.api.commerce.adobe.com/tenant-1/store",
      "invalid-saas-tenant",
    ],
    ["https://na1.api.commerce.adobe.com/tenant_1", "invalid-saas-tenant"],
  ])("refuses %s with %s", (value, code) => {
    expect(() => parseInstanceUrl(value)).toThrow(
      expect.objectContaining({ code, exitCode: 2 })
    );
  });
});
