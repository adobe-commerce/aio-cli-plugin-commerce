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

const paas = ["https://shop.example.com"];

const saas = [tenant.serviceURLs.rest];

const listing = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";

const scenarios: Scenario[] = [
  {
    name: "doctor performs read-only probes",
    steps: [
      {
        command: "doctor",
        args: ["--checks", "graphql,rest", "https://shop.example.com"],
      },
    ],
    expected: {
      code: 0,
      output: {
        checks: [
          { name: "graphql", status: "passed" },
          { name: "rest", status: "passed" },
        ],
      },
    },
  },
];

describe("doctor command", () => {
  it("uses only the advertised admin endpoint without forwarding credentials", () => {
    expect(
      runCli("doctor", [...saas, "--checks", "admin"], {
        routes: [
          {
            method: "head",
            url: tenant.serviceURLs.admin,
            requestHeaders: { authorization: null, "x-api-key": null },
            responses: [
              {
                status: 302,
                headers: { location: "https://login.example.com" },
              },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 0,
      output: { checks: [{ name: "admin", status: "passed" }] },
    });
  });

  it("performs read-only probes and reports unsupported capabilities honestly", () => {
    expect(runCli("doctor", paas)).toMatchObject({
      code: 0,
      output: {
        checks: [
          { name: "graphql", status: "passed" },
          { name: "rest", status: "passed" },
          { name: "admin", status: "skipped" },
        ],
      },
    });
  });

  it("probes the SaaS storefront with a real anonymous query", () => {
    expect(
      runCli("doctor", [...saas, "--checks", "graphql"], {
        routes: [
          {
            method: "post",
            url: tenant.serviceURLs.graphQL,
            requestHeaders: { authorization: null },
            requestBody: '{"query":"query { storeConfig { store_code } }"}',
            responses: [
              {
                status: 200,
                text: '{"data":{"storeConfig":{"store_code":"default"}}}',
              },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 0,
      output: { checks: [{ name: "graphql", status: "passed" }] },
    });
  });

  it("distinguishes real GraphQL failures from unsupported Optimizer capabilities", () => {
    expect(
      runCli("doctor", saas, {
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
          {
            method: "post",
            url: tenant.serviceURLs.graphQL,
            responses: [
              { status: 200, text: '{"errors":[{"message":"denied"}]}' },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 1,
      output: {
        checks: [
          { name: "graphql", status: "failed" },
          { name: "rest", status: "skipped" },
          { name: "admin", status: "skipped" },
        ],
      },
    });
  });

  it("fails on an instance that is not ready, with the step that follows it, before any probe", () => {
    const result = runCli("doctor", saas, {
      routes: [
        {
          method: "get",
          url: listing,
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
      code: 1,
      output: {
        error: {
          code: "instance-not-ready",
          next: [
            {
              argv: [
                "aio",
                "commerce",
                "instance",
                "info",
                tenant.serviceURLs.rest,
                "--follow",
              ],
            },
          ],
        },
      },
    });

    expect(result.requests).not.toContain("graphql");
  });

  it("names the status a failed probe got", () => {
    const result = runCli("doctor", [...paas, "--checks", "rest"], {
      routes: [
        {
          method: "get",
          url: "https://shop.example.com/rest/all/V1/store/storeConfigs",
          responses: [{ status: 404, text: "{}" }],
        },
      ],
    });

    expect(result).toMatchObject({
      code: 1,
      output: { checks: [{ name: "rest", status: "failed" }] },
    });

    expect(result.stdout).toContain("HTTP 404");
  });
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
