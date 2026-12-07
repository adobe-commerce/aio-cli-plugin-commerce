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

const target = [tenant.serviceURLs.rest];

const targetArgs = [tenant.serviceURLs.rest];

const scenarios: Scenario[] = [
  {
    name: "open JSON returns the Admin destination without a browser",
    steps: [{ command: "open", args: targetArgs }],
    expected: {
      code: 0,
      output: {
        url: "https://experience.adobe.com/#/@org%40AdobeOrg/commerce/cloud-service/admin/tenant-code",
      },
    },
  },
];

describe("open command", () => {
  it("opens the Optimizer Studio of an optimizer instance", () => {
    const studio =
      "https://experience.adobe.com/#/@org%40AdobeOrg/in:tenant-code/commerce-optimizer-studio";

    expect(
      runCli("open", target, {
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
                      product: "COMMERCE_OPTIMIZER",
                      serviceURLs: {
                        graphQL:
                          "https://na1.api.commerce.adobe.com/tenant-code/graphql",
                        commerceOptimizerStudio: studio,
                      },
                    },
                  ],
                }),
              },
            ],
          },
        ],
      })
    ).toMatchObject({ code: 0, output: { url: studio } });
  });
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
