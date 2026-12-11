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

import { tenant } from "#test/fixtures/ccm.fixture";
import { runCli, runScenario } from "#test/utils/cli";

import type { Scenario } from "#test/utils/cli";

const target = [tenant.serviceURLs.rest];

const targetArgs = [tenant.serviceURLs.rest];

const scenarios: Scenario[] = [
  {
    name: "info resolves the authorized canonical resource",
    steps: [{ command: "info", args: targetArgs }],
    expected: { code: 0, output: { instance: { id: tenant.tenantId } } },
  },
  {
    name: "info shows the facts of the instance, its aliases and its selection",
    steps: [
      { command: "use", args: [...targetArgs, "--alias", "live"] },
      { command: "info", args: ["live"] },
    ],
    expected: {
      code: 0,
      output: {
        instance: {
          name: "test-instance",
          id: "11111111-1111-4111-8111-111111111111",
          state: "READY",
          product: "COMMERCE_AS_A_CLOUD_SERVICE",
          environment: "PRODUCTION",
          region: "NA",
          baseUrl: "https://na1.api.commerce.adobe.com/tenant-code",
          adminUrl: "https://na1.admin.commerce.adobe.com/tenant-code",
          experienceUrl:
            "https://experience.adobe.com/#/@org%40AdobeOrg/in:tenant-code/commerce/cloud-service/admin/admin/dashboard/",
          graphqlUrl: "https://na1.api.commerce.adobe.com/tenant-code/graphql",
          apiUrl: "https://na1.api.commerce.adobe.com/tenant-code",
          aliases: ["live"],
          selected: true,
          selection: "global",
        },
      },
    },
  },
];

describe("info command", () => {
  it.each([
    {
      name: "the URLs Commerce Cloud Manager sends for a ready instance, over its cell code",
      selector: "https://na1.api.commerce.adobe.com/tenant-code",
      record: { ...tenant, cellCode: "na1-retired" },
      urls: {
        baseUrl: "https://na1.api.commerce.adobe.com/tenant-code",
        adminUrl: "https://na1.admin.commerce.adobe.com/tenant-code",
        experienceUrl:
          "https://experience.adobe.com/#/@org%40AdobeOrg/in:tenant-code/commerce/cloud-service/admin/admin/dashboard/",
        graphqlUrl: "https://na1.api.commerce.adobe.com/tenant-code/graphql",
        apiUrl: "https://na1.api.commerce.adobe.com/tenant-code",
      },
    },
    {
      name: "the API URLs of a pending instance, built from its cell code, and no Admin or Experience URL",
      selector: "https://na1-sandbox.api.commerce.adobe.com/tenant-code",
      record: {
        ...tenant,
        cellCode: "na1-sandbox",
        state: "IN_PROGRESS",
        serviceURLs: {},
      },
      urls: {
        baseUrl: "https://na1-sandbox.api.commerce.adobe.com/tenant-code",
        adminUrl: null,
        experienceUrl: null,
        graphqlUrl:
          "https://na1-sandbox.api.commerce.adobe.com/tenant-code/graphql",
        apiUrl: "https://na1-sandbox.api.commerce.adobe.com/tenant-code",
      },
    },
    {
      name: "the catalog URL of a pending optimizer instance, built from its cell code, and no Optimizer Studio",
      selector: "https://na1-sandbox.api.commerce.adobe.com/optimizer-code",
      record: {
        ...tenant,
        code: "optimizer-code",
        cellCode: "na1-sandbox",
        product: "COMMERCE_OPTIMIZER",
        state: "IN_PROGRESS",
        serviceURLs: {},
      },
      urls: {
        baseUrl: "https://na1-sandbox.api.commerce.adobe.com/optimizer-code",
        adminUrl: null,
        experienceUrl: null,
        graphqlUrl:
          "https://na1-sandbox.api.commerce.adobe.com/optimizer-code/graphql",
        apiUrl:
          "https://na1-sandbox.api.commerce.adobe.com/optimizer-code/v1/catalog",
      },
    },
    {
      name: "the Optimizer Studio and catalog URLs Commerce Cloud Manager sends for a ready optimizer instance",
      selector: "https://na1.api.commerce.adobe.com/optimizer-code",
      record: {
        ...tenant,
        code: "optimizer-code",
        cellCode: null,
        product: "COMMERCE_OPTIMIZER",
        serviceURLs: {
          graphQL: "https://na1.api.commerce.adobe.com/optimizer-code/graphql",
          catalog:
            "https://na1.api.commerce.adobe.com/optimizer-code/v1/catalog",
          commerceOptimizerStudio:
            "https://experience.adobe.com/#/@org%40AdobeOrg/in:optimizer-code/commerce-optimizer-studio",
        },
      },
      urls: {
        baseUrl: "https://na1.api.commerce.adobe.com/optimizer-code",
        adminUrl:
          "https://experience.adobe.com/#/@org%40AdobeOrg/in:optimizer-code/commerce-optimizer-studio",
        experienceUrl: null,
        graphqlUrl: "https://na1.api.commerce.adobe.com/optimizer-code/graphql",
        apiUrl: "https://na1.api.commerce.adobe.com/optimizer-code/v1/catalog",
      },
    },
  ])("shows $name", ({ selector, record, urls }) => {
    expect(
      runCli("info", [selector], {
        routes: [
          {
            method: "get",
            url: "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org",
            responses: [
              { status: 200, text: JSON.stringify({ tenants: [record] }) },
            ],
          },
          {
            method: "get",
            url: "https://ccm.api.commerce.adobe.com/api/v1/tenants/:id/owner/:org",
            responses: [{ status: 200, text: JSON.stringify(record) }],
          },
        ],
      })
    ).toMatchObject({ code: 0, output: { instance: urls } });
  });

  it("reads pending status once successfully without follow", () => {
    expect(runCli("info", target, { scenario: "pending" })).toMatchObject({
      code: 0,
      output: { instance: { state: "IN_PROGRESS" } },
      stderr: "",
    });
  });
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
