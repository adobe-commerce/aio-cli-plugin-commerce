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
import { describe, expect, it } from "vite-plus/test";

import { tenant } from "#test/fixtures/ccm.fixture";
import { runCli, runScenario } from "#test/utils/cli";

import type { Scenario } from "#test/utils/cli";

const scenarios: Scenario[] = [
  {
    name: "selection reports the instance it replaced",
    prepare: () => {
      config.set("commerce.instance", {
        orgId: tenant.ownerId,
        baseUrl: "https://shop.example.com",
        type: "paas",
      });
    },
    steps: [{ command: "use", args: [tenant.serviceURLs.rest] }],
    expected: {
      code: 0,
      output: {
        outcome: "selected",
        instance: { baseUrl: tenant.serviceURLs.rest },
        previous: { baseUrl: "https://shop.example.com" },
      },
      configChanged: true,
    },
  },
  {
    name: "selecting the selected instance again changes nothing",
    prepare: () => {
      config.set("commerce.instance", {
        orgId: tenant.ownerId,
        baseUrl: "https://shop.example.com",
        type: "paas",
      });
    },
    steps: [{ command: "use", args: ["https://shop.example.com"] }],
    expected: {
      code: 0,
      output: { outcome: "unchanged" },
      configChanged: false,
    },
  },
  {
    name: "selecting the selected instance again replaces a region and environment that differ from Commerce Cloud Manager's",
    prepare: () => {
      config.set("commerce.instance", {
        orgId: tenant.ownerId,
        baseUrl: tenant.serviceURLs.rest,
        type: "saas",
        tenantId: tenant.code,
        region: "na1",
        environment: "prod",
      });
    },
    steps: [{ command: "use", args: [tenant.serviceURLs.rest] }],
    expected: {
      code: 0,
      output: {
        outcome: "selected",
        instance: { region: "NA", environment: "PRODUCTION" },
      },
      configChanged: true,
    },
  },
  {
    name: "selection dry-run does not write context",
    steps: [
      {
        command: "use",
        args: ["https://shop.example.com", "--dry-run"],
      },
    ],
    expected: {
      code: 0,
      output: { dryRun: true },
      requests: "",
      configChanged: false,
    },
  },
  {
    name: "use without a target never reuses a saved default outside a TTY",
    prepare: () => {
      config.set("commerce.instance", {
        orgId: tenant.ownerId,
        baseUrl: "https://shop.example.com",
        type: "paas",
      });
    },
    steps: [{ command: "use", args: [] }],
    expected: {
      code: 2,
      output: { error: { code: "missing-input" } },
      requests: "",
    },
  },
  {
    name: "selection by a tenant id the organization doesn't have fails without writes",
    steps: [{ command: "use", args: [tenant.name] }],
    expected: {
      code: 3,
      output: { error: { code: "instance-not-found" } },
      configChanged: false,
    },
  },
  {
    name: "selection rejects a GraphQL endpoint without writes",
    steps: [
      {
        command: "use",
        args: ["https://shop.example.com/tenant/graphql"],
      },
    ],
    expected: {
      code: 2,
      output: { error: { code: "invalid-instance-url" } },
      configChanged: false,
      requests: "",
    },
  },
  {
    name: "selection rejects a REST resource without writes",
    steps: [
      {
        command: "use",
        args: ["https://shop.example.com/tenant/rest/default/V1/products"],
      },
    ],
    expected: {
      code: 2,
      output: { error: { code: "invalid-instance-url" } },
      configChanged: false,
      requests: "",
    },
  },
];

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});

describe("saved instance", () => {
  const saas = {
    orgId: "org@AdobeOrg",
    baseUrl: "https://na1.api.commerce.adobe.com/tenant-code",
    type: "saas",
    tenantId: "tenant-code",
    name: "test-instance",
    region: "NA",
    environment: "PRODUCTION",
  };

  it.each([
    {
      selector: "https://na1.api.commerce.adobe.com/tenant-code/",
      instance: saas,
    },
    { selector: "tenant-code", instance: saas },
    {
      selector: "https://shop.example.com/store",
      instance: {
        orgId: "org@AdobeOrg",
        baseUrl: "https://shop.example.com/store",
        type: "paas",
      },
    },
  ])("saves the instance $selector names", ({ selector, instance }) => {
    const { code, output } = runCli("use", [selector]);

    expect({ code, output }).toStrictEqual({
      code: 0,
      output: { outcome: "selected", instance, previous: null },
    });

    config.reload();

    expect(config.get("commerce.instance", "global")).toStrictEqual(instance);
  });

  it("saves globally in a folder whose .aio selects another instance, naming that instance in a warning and the selected one in the doctor step", () => {
    const { code, stdout, stderr, configChanged } = runScenario({
      local: true,
      steps: [
        { command: "use", args: ["https://shop.example.com/"], json: false },
      ],
    });

    expect({ code, stdout, configChanged }).toStrictEqual({
      code: 0,
      stdout: "https://shop.example.com\n",
      configChanged: true,
    });

    expect(stderr).toContain("https://local.example.com");

    expect(stderr).toContain(
      "aio commerce instance doctor https://shop.example.com"
    );
  });

  it("selects a pending instance by the base URL of its cell", () => {
    const { code, output } = runCli(
      "use",
      ["https://eu1-sandbox.api.commerce.adobe.com/pending-code"],
      {
        routes: [
          {
            method: "get",
            url: "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org",
            responses: [
              {
                status: 200,
                text: JSON.stringify({
                  tenants: [
                    {
                      ...tenant,
                      code: "pending-code",
                      cellCode: "eu1-sandbox",
                      state: "NOT_READY",
                      serviceURLs: {},
                    },
                  ],
                }),
              },
            ],
          },
        ],
      }
    );

    expect({ code, output }).toMatchObject({
      code: 0,
      output: {
        outcome: "selected",
        instance: {
          baseUrl: "https://eu1-sandbox.api.commerce.adobe.com/pending-code",
          tenantId: "pending-code",
        },
      },
    });
  });

  it.each([
    "https://na1.admin.commerce.adobe.com/tenant-code",
    "https://experience.adobe.com/#/@org%40AdobeOrg/in:tenant-code/commerce/cloud-service/admin/admin/dashboard/",
  ])("refuses %s, naming the instance's base URL", (selector) => {
    expect(runCli("use", [selector])).toMatchObject({
      code: 2,
      output: {
        error: {
          code: "invalid-saas-host",
          details: {
            baseUrl: "https://na1.api.commerce.adobe.com/tenant-code",
          },
        },
      },
      configChanged: false,
    });
  });

  it("refuses a SaaS URL without a tenant id before any request or write", () => {
    expect(runCli("use", ["https://na1.api.commerce.adobe.com"])).toMatchObject(
      {
        code: 2,
        output: { error: { code: "invalid-saas-tenant" } },
        requests: "",
        configChanged: false,
      }
    );
  });
});
