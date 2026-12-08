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

import { stripVTControlCharacters } from "node:util";

import { describe, expect, it } from "vite-plus/test";

import { tenant } from "#test/fixtures/ccm.fixture";
import { runCli, runScenario } from "#test/utils/cli";

import type { Scenario } from "#test/utils/cli";

const listing = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";

const scenarios: Scenario[] = [
  {
    name: "listing does not require a default",
    steps: [{ command: "list", args: [] }],
    expected: {
      code: 0,
      output: {
        instances: [
          {
            tenantId: tenant.tenantId,
            environment: "PRODUCTION",
            baseUrl: tenant.serviceURLs.rest,
            experienceUrl:
              "https://experience.adobe.com/#/@org%40AdobeOrg/commerce/cloud-service/admin/tenant-code",
            selected: false,
          },
        ],
      },
    },
  },
  {
    name: "listing marks the saved instance and shows its aliases",
    steps: [
      { command: "use", args: [tenant.serviceURLs.rest, "--alias", "prod"] },
      { command: "list", args: [] },
    ],
    expected: {
      code: 0,
      output: {
        instances: [
          { tenantId: tenant.tenantId, selected: true, aliases: ["prod"] },
        ],
      },
    },
  },
];

describe("list command", () => {
  it("filters by the lowercase words on its side and sorts by name", () => {
    const result = runCli("list", ["--state", "ready,in-progress"], {
      routes: [
        {
          method: "get",
          url: listing,
          responses: [
            {
              status: 200,
              text: JSON.stringify({
                tenants: [
                  { ...tenant, tenantId: "zeta", name: "zeta" },
                  { ...tenant, tenantId: "mid", name: "mid", state: "ERROR" },
                  {
                    ...tenant,
                    tenantId: "alpha",
                    name: "alpha",
                    state: "IN_PROGRESS",
                    product: "COMMERCE_OPTIMIZER",
                  },
                ],
              }),
            },
          ],
        },
      ],
    });

    expect(result).toMatchObject({
      code: 0,
      output: {
        instances: [
          { name: "alpha", state: "IN_PROGRESS", experienceUrl: null },
          { name: "zeta", state: "READY" },
        ],
      },
    });

    expect(result.requests).not.toContain("?");
  });

  it("links each base URL to the UI open opens, on a terminal that shows hyperlinks", () => {
    const optimizer = "https://na1.api.commerce.adobe.com/optimizer-code";
    const pending = "https://eu1-sandbox.api.commerce.adobe.com/pending-code";

    const result = runCli("list", [], {
      json: false,
      env: {
        TEST_STDOUT_TERMINAL: "true",
        TERM_PROGRAM: "WezTerm",
        CI: "",
        NO_COLOR: "",
      },
      routes: [
        {
          method: "get",
          url: listing,
          responses: [
            {
              status: 200,
              text: JSON.stringify({
                tenants: [
                  tenant,
                  {
                    ...tenant,
                    name: "optimizer",
                    code: "optimizer-code",
                    product: "COMMERCE_OPTIMIZER",
                    serviceURLs: {
                      graphQL: `${optimizer}/graphql`,
                      commerceOptimizerStudio:
                        "https://experience.adobe.com/#/@org%40AdobeOrg/in:optimizer-code/commerce-optimizer-studio",
                    },
                  },
                  {
                    ...tenant,
                    name: "pending",
                    code: "pending-code",
                    cellCode: "eu1-sandbox",
                    state: "IN_PROGRESS",
                    product: "CATALOG_LITE",
                    serviceURLs: {},
                  },
                ],
              }),
            },
          ],
        },
      ],
    });

    expect(result.code).toBe(0);

    const products = stripVTControlCharacters(result.stdout)
      .trim()
      .split("\n")
      .map((line) => line.split(/ {2,}/u)[2]);

    expect(products).toStrictEqual(["PRODUCT", "ACO", "CATALOG_LITE", "ACCS"]);

    expect(result.stdout).toContain(
      `\u001B]8;;https://experience.adobe.com/#/@org%40AdobeOrg/commerce/cloud-service/admin/tenant-code\u0007${tenant.serviceURLs.rest}\u001B]8;;\u0007`
    );

    expect(result.stdout).toContain(
      `\u001B]8;;https://experience.adobe.com/#/@org%40AdobeOrg/in:optimizer-code/commerce-optimizer-studio\u0007${optimizer}\u001B]8;;\u0007`
    );

    expect(result.stdout).toContain(
      `\u001B]8;;${pending}\u0007${pending}\u001B]8;;\u0007`
    );
  });

  it("writes where the organization and the saved instance came from, and the request, with --verbose", () => {
    const result = runScenario({
      steps: [
        { command: "use", args: [tenant.serviceURLs.rest] },
        { command: "list", args: ["--verbose"] },
      ],
    });

    const lines: unknown = JSON.parse(
      `[${result.stderr.trim().replaceAll("\n", ",")}]`
    );

    expect(lines).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          orgId: "org@AdobeOrg",
          orgSource: "global",
        }),
        expect.objectContaining({
          baseUrl: tenant.serviceURLs.rest,
          source: "global",
        }),
        expect.objectContaining({
          method: "GET",
          url: "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/org%40AdobeOrg",
          status: 200,
        }),
      ])
    );

    expect(result.stderr).not.toContain("test-user-token");
  });

  it("refuses a state it doesn't know before any request", () => {
    expect(runCli("list", ["--state", "ready,gone"])).toMatchObject({
      code: 2,
      output: {
        error: {
          code: "invalid-input",
          details: { invalid: [{ input: "state", value: "gone" }] },
        },
      },
      requests: "",
    });
  });

  it("lists an instance that has neither a cell code nor URLs, without a base URL", () => {
    expect(
      runCli("list", [], {
        routes: [
          {
            method: "get",
            url: listing,
            responses: [
              {
                status: 200,
                text: JSON.stringify({
                  tenants: [
                    {
                      ...tenant,
                      cellCode: null,
                      state: "ERROR",
                      serviceURLs: {},
                    },
                  ],
                }),
              },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 0,
      output: { instances: [{ tenantId: tenant.tenantId, baseUrl: null }] },
    });
  });

  it("uses public owner-scoped listing and gives pending instances the base URL of their cell", () => {
    const result = runCli("list", [], {
      routes: [
        {
          method: "get",
          url: listing,
          requestHeaders: {
            authorization: "Bearer test-user-token",
            "x-gw-ims-ownerorg": null,
          },
          responses: [
            {
              status: 200,
              text: JSON.stringify({
                tenants: [
                  {
                    ...tenant,
                    code: "pending-code",
                    cellCode: "eu1-sandbox",
                    state: "IN_PROGRESS",
                    serviceURLs: {},
                  },
                ],
              }),
            },
          ],
        },
      ],
    });

    expect(result).toMatchObject({
      code: 0,
      output: {
        instances: [
          {
            tenantId: tenant.tenantId,
            state: "IN_PROGRESS",
            baseUrl: "https://eu1-sandbox.api.commerce.adobe.com/pending-code",
          },
        ],
      },
    });

    expect(result.requests).toContain("/tenants/owner/org%40AdobeOrg");
  });
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
