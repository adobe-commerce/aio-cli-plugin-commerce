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
import type { Scenario } from "#test/fixtures/cli.test-utils";
import { tenant } from "#test/fixtures/commerce-cloud-manager.fixture";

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
            baseUrl: tenant.serviceURLs.rest,
            selected: false,
          },
        ],
      },
    },
  },
  {
    name: "listing marks the saved instance",
    steps: [
      { command: "use", args: [tenant.serviceURLs.rest] },
      { command: "list", args: [] },
    ],
    expected: {
      code: 0,
      output: { instances: [{ tenantId: tenant.tenantId, selected: true }] },
    },
  },
];

describe("list command", () => {
  it("uses public owner-scoped listing and preserves pending tenants without URLs", () => {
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
                tenants: [{ ...tenant, state: "IN_PROGRESS", serviceURLs: {} }],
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
            serviceURLs: {},
            baseUrl: null,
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
