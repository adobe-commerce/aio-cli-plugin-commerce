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

import { runCli, runScenario } from "#test/fixtures/cli.test-utils";
import type { Scenario } from "#test/fixtures/cli.test-utils";
import { tenant } from "#test/fixtures/commerce-cloud-manager.fixture";

const scenarios: Scenario[] = [
  {
    name: "selection saves globally inside an app project bound to another instance",
    local: true,
    steps: [
      { command: "use", args: ["--instance", "https://shop.example.com/"] },
    ],
    expected: {
      code: 0,
      output: {
        instance: {
          orgId: tenant.ownerId,
          baseUrl: "https://shop.example.com",
        },
      },
      configChanged: true,
    },
  },
  {
    name: "selection reports the instance it replaced",
    prepare: () => {
      config.set("commerce.instance", {
        orgId: tenant.ownerId,
        baseUrl: "https://shop.example.com",
        type: "paas",
      });
    },
    steps: [{ command: "use", args: [tenant.tenantId] }],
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
    name: "selection dry-run does not write context",
    steps: [
      {
        command: "use",
        args: ["--instance", "https://shop.example.com", "--dry-run"],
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
    name: "selection by a name no instance has fails as not found",
    steps: [{ command: "use", args: ["missing-instance"] }],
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
        args: ["--instance", "https://shop.example.com/tenant/graphql"],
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
        args: [
          "--instance",
          "https://shop.example.com/tenant/rest/default/V1/products",
        ],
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
    region: "na1",
    environment: "prod",
  };

  it.each([
    {
      selector: "https://na1.api.commerce.adobe.com/tenant-code/",
      instance: saas,
    },
    { selector: "test-instance", instance: saas },
    { selector: "tenant-code", instance: saas },
    { selector: "11111111-1111-4111-8111-111111111111", instance: saas },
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

  it("refuses a SaaS URL without a tenant id before any request or write", () => {
    expect(
      runCli("use", ["--instance", "https://na1.api.commerce.adobe.com"])
    ).toMatchObject({
      code: 2,
      output: { error: { code: "invalid-saas-tenant" } },
      requests: "",
      configChanged: false,
    });
  });
});
