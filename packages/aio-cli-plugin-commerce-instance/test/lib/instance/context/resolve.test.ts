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

import { silentLog } from "@adobe-commerce/common/output/log";
import config from "@adobe/aio-lib-core-config";
import { describe, expect, it } from "vite-plus/test";

import { resolveInstance, selectInstance } from "#lib/instance/context/resolve";
import {
  getInstance,
  readInstance,
  setInstance,
} from "#lib/instance/context/store";
import { runCli, runScenario } from "#test/fixtures/cli.test-utils";
import type { Scenario } from "#test/fixtures/cli.test-utils";
import { tenant } from "#test/fixtures/commerce-cloud-manager.fixture";

// Tests run without a terminal, as CI does.
const prompts = {
  json: false,
  output: {
    stdin: process.stdin,
    stdout: process.stdout,
    stderr: process.stderr,
    log: silentLog,
    stderrLog: silentLog,
  },
};

const listing = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";

const target = ["--instance", tenant.serviceURLs.rest];

const scenarios: Scenario[] = [
  {
    name: "a saved GraphQL endpoint fails before network access",
    prepare: () => {
      config.set("commerce.instance", {
        orgId: tenant.ownerId,
        baseUrl: "https://shop.example.com/tenant/graphql",
      });
    },
    steps: [{ command: "http", args: ["GET", "products"] }],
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
      });
    },
    steps: [{ command: "http", args: ["GET", "products"] }],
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

  it("does not fall back when a stored default belongs to another org", async () => {
    setInstance("https://store.example.com");

    config.set("console.org.code", "another@AdobeOrg");

    expect(readInstance()?.orgId).toBe("org@AdobeOrg");

    await expect(resolveInstance(undefined, prompts)).rejects.toMatchObject({
      code: "org-mismatch",
    });

    await expect(
      resolveInstance("https://explicit.example.com", prompts)
    ).resolves.toMatchObject({
      baseUrl: "https://explicit.example.com",
      orgId: "another@AdobeOrg",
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
      await expect(resolveInstance(baseUrl, prompts)).rejects.toMatchObject({
        code: "invalid-instance-url",
        exitCode: 2,
      });

      config.set("commerce.instance", { orgId: "org@AdobeOrg", baseUrl });

      expect(getInstance).toThrow(/base URL/u);
    }
  );

  it("never prompts for an absent target outside a TTY, even with a previous default", async () => {
    setInstance("https://store.example.com");

    await expect(selectInstance(prompts)).rejects.toMatchObject({
      code: "missing-input",
    });
  });
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
