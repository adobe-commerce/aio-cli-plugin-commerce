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

import { tmpdir } from "node:os";

import config from "@adobe/aio-lib-core-config";
import { describe, expect, it } from "vite-plus/test";

import {
  getInstance,
  readSavedInstance,
  setInstance,
} from "#lib/instance/context/store";
import { parseInstanceUrl } from "#lib/instance/context/url";
import { runCli, runScenario } from "#test/fixtures/cli.test-utils";
import type { Scenario } from "#test/fixtures/cli.test-utils";
import { tenant } from "#test/fixtures/commerce-cloud-manager.fixture";

const listing = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";

const target = ["--instance", tenant.serviceURLs.rest];

const scenarios: Scenario[] = [
  {
    name: "a saved GraphQL endpoint fails before network access",
    prepare: () => {
      config.set("commerce.instance", {
        orgId: tenant.ownerId,
        baseUrl: "https://shop.example.com/tenant/graphql",
        type: "paas",
      });
    },
    steps: [{ command: "get", args: [] }],
    expected: {
      code: 2,
      output: { error: { code: "invalid-instance-url" } },
      configChanged: false,
      requests: "",
    },
  },
  {
    name: "a saved REST resource fails before network access",
    prepare: () => {
      config.set("commerce.instance", {
        orgId: tenant.ownerId,
        baseUrl: "https://shop.example.com/tenant/rest/default/V1/products",
        type: "paas",
      });
    },
    steps: [{ command: "get", args: [] }],
    expected: {
      code: 2,
      output: { error: { code: "invalid-instance-url" } },
      configChanged: false,
      requests: "",
    },
  },
];

describe("instance resolution", () => {
  it("does not manufacture canonical identity from an unmanaged URL", () => {
    expect(
      runCli("get", ["--instance", "https://unmanaged.example.com"])
    ).toMatchObject({
      code: 3,
      output: { error: { code: "instance-not-found" } },
    });
  });

  it.each([
    { tenants: [tenant, tenant], code: "ambiguous-instance", exit: 1 },
    {
      tenants: [{ ...tenant, ownerId: "another@AdobeOrg" }],
      code: "ccm-org-mismatch",
      exit: 1,
    },
    {
      tenants: [{ ...tenant, state: "DEPROVISIONED" }],
      code: "instance-not-found",
      exit: 3,
    },
    {
      tenants: [{ ...tenant, userCanAccess: false }],
      code: "instance-forbidden",
      exit: 1,
    },
  ])(
    "rejects inaccessible or ambiguous selected targets: $code",
    ({ tenants, code, exit }) => {
      expect(
        runCli("get", target, {
          routes: [
            {
              method: "get",
              url: listing,
              responses: [{ status: 200, text: JSON.stringify({ tenants }) }],
            },
          ],
        })
      ).toMatchObject({ code: exit, output: { error: { code } } });
    }
  );

  it("does not fall back when a stored default belongs to another org", () => {
    setInstance("https://store.example.com");

    config.set("console.org.code", "another@AdobeOrg");

    expect(readSavedInstance(tmpdir())?.orgId).toBe("org@AdobeOrg");

    expect(runCli("get", [])).toMatchObject({
      code: 1,
      output: { error: { code: "org-mismatch" } },
      requests: "",
    });

    expect(
      runCli("use", ["--instance", "https://explicit.example.com", "--dry-run"])
    ).toMatchObject({
      code: 0,
      output: {
        target: {
          org: "another@AdobeOrg",
          instance: { baseUrl: "https://explicit.example.com" },
        },
      },
    });
  });

  it.each([
    "https://shop.example.com/graphql",
    "https://shop.example.com/admin/graphql",
    "https://shop.example.com/rest",
    "https://shop.example.com/rest/default/V1/products",
    "https://api.commerce.adobe.com/tenant/V1/products",
    "https://api.commerce.adobe.com/tenant/v1/catalog",
    "https://shop.example.com/tenant/%67raphql",
    "https://shop.example.com/tenant%252fV1/products",
  ])(
    "rejects API endpoint URLs from explicit and saved context: %s",
    (baseUrl) => {
      expect(() => parseInstanceUrl(baseUrl)).toThrow(
        expect.objectContaining({ code: "invalid-instance-url", exit: "usage" })
      );

      config.set("commerce.instance", {
        orgId: "org@AdobeOrg",
        baseUrl,
        type: "paas",
      });

      expect(() => getInstance(tmpdir())).toThrow(
        expect.objectContaining({ code: "invalid-instance-url" })
      );
    }
  );
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
