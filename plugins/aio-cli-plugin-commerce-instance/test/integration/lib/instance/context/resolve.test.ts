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

import { readSelectedOrg, readToken } from "@adobe/aio-cli-lib-commerce";
import config from "@adobe/aio-lib-core-config";
import { describe, expect, it } from "vite-plus/test";

import {
  getInstance,
  readSavedInstance,
  setInstance,
} from "#lib/instance/context/store";
import { parseInstanceUrl } from "#lib/instance/context/url";
import { tenant } from "#test/fixtures/ccm.fixture";
import { runCli, runScenario } from "#test/utils/cli";

import type { Scenario } from "#test/utils/cli";

// The org read of a hook, which never starts a login.
const readOrg = async () =>
  await readSelectedOrg(
    async () => await readToken({ stderr: process.stderr, interactive: false })
  );

const listing = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";

const target = [tenant.serviceURLs.rest];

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
    steps: [{ command: "info", args: [] }],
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
    steps: [{ command: "info", args: [] }],
    expected: {
      code: 2,
      output: { error: { code: "invalid-instance-url" } },
      configChanged: false,
      requests: "",
    },
  },
];

describe("instance resolution", () => {
  it("refuses a PaaS instance before any request", () => {
    expect(runCli("info", ["https://unmanaged.example.com"])).toMatchObject({
      code: 1,
      output: { error: { code: "paas-unsupported" } },
      requests: "",
    });
  });

  it.each([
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
    "rejects inaccessible selected targets: $code",
    ({ tenants, code, exit }) => {
      expect(
        runCli("info", target, {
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
    setInstance({
      orgId: "org@AdobeOrg",
      baseUrl: "https://store.example.com",
      type: "paas",
    });

    config.set("console.org.code", "another@AdobeOrg");

    expect(readSavedInstance(tmpdir())?.orgId).toBe("org@AdobeOrg");

    expect(runCli("info", [])).toMatchObject({
      code: 1,
      output: { error: { code: "org-mismatch" } },
      requests: "",
    });

    expect(
      runCli("use", ["https://explicit.example.com", "--dry-run"])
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
    async (baseUrl) => {
      expect(() => parseInstanceUrl(baseUrl)).toThrow(
        expect.objectContaining({ code: "invalid-instance-url", exit: "usage" })
      );

      config.set("commerce.instance", {
        orgId: "org@AdobeOrg",
        baseUrl,
        type: "paas",
      });

      await expect(getInstance(tmpdir(), readOrg)).rejects.toThrow(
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
