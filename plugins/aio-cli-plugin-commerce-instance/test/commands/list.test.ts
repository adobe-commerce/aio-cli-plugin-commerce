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

import { runCli, runScenario } from "#test/fixtures/cli.test-utils";
import { tenant } from "#test/fixtures/commerce-cloud-manager.fixture";

import type { Scenario } from "#test/fixtures/cli.test-utils";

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
          { name: "alpha", state: "IN_PROGRESS" },
          { name: "zeta", state: "READY" },
        ],
      },
    });

    expect(result.requests).not.toContain("?");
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
