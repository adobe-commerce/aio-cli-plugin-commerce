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

import { runCli, runScenario } from "../../../fixtures/cli.test-utils.ts";
import type { Scenario } from "../../../fixtures/cli.test-utils.ts";
import { tenant } from "../../../fixtures/commerce-cloud-manager.fixture.ts";

const listing = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";

const target = ["--instance", tenant.serviceURLs.rest];

const targetArgs = ["--instance", tenant.serviceURLs.rest];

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
  it("does not substitute Optimizer Studio for Commerce Admin", () => {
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
                  tenants: [{ ...tenant, product: "COMMERCE_OPTIMIZER" }],
                }),
              },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 1,
      output: { error: { code: "admin-unsupported" } },
    });
  });
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
