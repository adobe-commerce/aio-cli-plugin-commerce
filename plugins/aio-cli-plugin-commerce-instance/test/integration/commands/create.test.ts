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

import type { FixtureRoute } from "#test/fixtures/http.fixture";
import type { Scenario } from "#test/utils/cli";

const listing = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";

const create = ["--name", "new", "--environment", "sandbox", "--region", "na"];

const transient = { status: 503, headers: { "retry-after": "0" } };

const createArgs = [
  "--name",
  "new",
  "--environment",
  "sandbox",
  "--region",
  "na",
];

const targetArgs = ["--instance", tenant.serviceURLs.rest];

const scenarios: Scenario[] = [
  {
    name: "creation dry-run does not POST or change context",
    steps: [
      {
        command: "create",
        args: [...createArgs, "--data-pack", "adobe-store", "--dry-run"],
      },
    ],
    expected: {
      code: 0,
      output: {
        dryRun: true,
        changes: [{ request: { dataPack: { code: "ADOBE_STORE" } } }],
      },
      mutations: 0,
      configChanged: false,
    },
  },
  {
    name: "creation waits for READY and preserves the global default",
    steps: [
      {
        command: "create",
        args: [...createArgs, "--follow", "--timeout", "1s"],
      },
    ],
    expected: {
      code: 0,
      output: { outcome: "created", instance: { state: "READY" } },
      mutations: 1,
      configChanged: false,
    },
  },
  {
    name: "creation requires explicit CI inputs",
    steps: [{ command: "create", args: ["--name", "new"] }],
    expected: {
      code: 2,
      output: { error: { code: "missing-input" } },
      mutations: 0,
    },
  },
  {
    name: "Optimizer creation is metadata validated",
    steps: [
      {
        command: "create",
        args: [...createArgs, "--product", "aco", "--dry-run"],
      },
    ],
    expected: {
      code: 0,
      output: {
        dryRun: true,
        changes: [{ request: { product: "COMMERCE_OPTIMIZER" } }],
      },
      mutations: 0,
    },
  },
  {
    name: "creation reports every invalid input at once with the allowed values",
    steps: [
      {
        command: "create",
        args: [
          ...createArgs.slice(0, 4),
          "--region",
          "eu",
          "--data-pack",
          "nope",
        ],
      },
    ],
    expected: {
      code: 2,
      output: {
        error: {
          code: "invalid-input",
          next: [
            { argv: ["aio", "commerce", "instance", "create", "options"] },
          ],
          details: {
            invalid: [
              { input: "region", value: "eu", allowed: ["na"] },
              { input: "data-pack", value: "nope", allowed: ["adobe-store"] },
            ],
          },
        },
      },
      mutations: 0,
    },
  },
  {
    name: "creation accepts only the cloud providers the region offers for the product",
    steps: [
      {
        command: "create",
        args: [...createArgs, "--product", "aco", "--cloud-provider", "azure"],
      },
    ],
    expected: {
      code: 2,
      output: {
        error: {
          code: "invalid-input",
          details: {
            invalid: [
              { input: "cloud-provider", value: "azure", allowed: ["aws"] },
            ],
          },
        },
      },
      mutations: 0,
    },
  },
  {
    name: "create does not accept a reference-instance selector",
    steps: [{ command: "create", args: targetArgs }],
    expected: {
      code: 2,
      output: { error: { code: "invalid-usage" } },
      requests: "",
    },
  },
];

describe("create command", () => {
  it("sends one metadata-compatible Optimizer creation request", () => {
    expect(
      runCli(
        "create",
        [
          "--name",
          "optimizer",
          "--product",
          "aco",
          "--region",
          "na",
          "-e",
          "sandbox",
        ],
        {
          routes: [
            {
              method: "post",
              url: listing,
              requestBody:
                '{"name":"optimizer","product":"COMMERCE_OPTIMIZER","region":"NA","cloudProvider":"AWS","type":"SANDBOX"}',
              responses: [
                {
                  status: 200,
                  text: JSON.stringify({
                    ...tenant,
                    name: "optimizer",
                    product: "COMMERCE_OPTIMIZER",
                    serviceURLs: {},
                  }),
                },
              ],
            },
          ],
        }
      )
    ).toMatchObject({
      code: 0,
      mutations: 1,
      output: {
        instance: { name: "optimizer", product: "COMMERCE_OPTIMIZER" },
      },
    });
  });

  it("returns and prints the instance by the tenant id other commands take, without Commerce Cloud Manager's people and contract fields", () => {
    const routes: FixtureRoute[] = [
      {
        method: "post",
        url: listing,
        responses: [
          {
            status: 200,
            text: JSON.stringify({
              ...tenant,
              ownerName: "Example organization",
              contractId: "contract-1",
              aqoId: "aqo-1",
              cellId: "cell-1",
              createdBy: {
                firstName: "Ada",
                lastName: "Example",
                email: "ada@example.com",
                username: "ada",
              },
            }),
          },
        ],
      },
    ];

    const created = runCli("create", create, { routes });

    expect(created).toMatchObject({
      code: 0,
      output: {
        outcome: "accepted",
        instance: { id: tenant.tenantId, tenantId: "tenant-code" },
      },
    });

    for (const field of [
      "ownerId",
      "ownerName",
      "contractId",
      "aqoId",
      "cellId",
      "createdBy",
    ]) {
      expect(created.output).not.toHaveProperty(["instance", field]);
    }

    expect(runCli("info", ["tenant-code"])).toMatchObject({
      code: 0,
      output: { instance: { id: tenant.tenantId, tenantId: "tenant-code" } },
    });

    expect(runCli("create", create, { routes, json: false })).toMatchObject({
      code: 0,
      stdout: "tenant-code\n",
    });
  });

  it.each([
    {
      name: "the one --cloud-provider names",
      args: ["--cloud-provider", "azure"],
      routes: [],
    },
    {
      name: "the only one the region offers",
      args: [],
      routes: [
        {
          method: "get" as const,
          url: "https://ccm.api.commerce.adobe.com/api/v1/metadata",
          responses: [
            {
              status: 200,
              text: JSON.stringify({
                regions: [
                  {
                    code: "NA",
                    products: ["COMMERCE_AS_A_CLOUD_SERVICE"],
                    environments: ["SANDBOX"],
                    cloudProviders: [
                      {
                        code: "AZURE",
                        products: ["COMMERCE_AS_A_CLOUD_SERVICE"],
                        environments: ["SANDBOX"],
                      },
                    ],
                  },
                ],
                availableDataPacks: [],
              }),
            },
          ],
        },
      ],
    },
  ])("creates the instance on $name", ({ args, routes }) => {
    expect(
      runCli("create", [...create, ...args], {
        routes: [
          ...routes,
          {
            method: "post",
            url: listing,
            requestBody:
              '{"name":"new","product":"COMMERCE_AS_A_CLOUD_SERVICE","region":"NA","cloudProvider":"AZURE","type":"SANDBOX"}',
            responses: [
              {
                status: 200,
                text: JSON.stringify({ ...tenant, cloudProvider: "AZURE" }),
              },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 0,
      mutations: 1,
    });
  });

  it("reports Commerce Cloud Manager's refusal for lack of credits as no-credits", () => {
    expect(
      runCli("create", create, {
        routes: [
          {
            method: "post",
            url: listing,
            responses: [
              {
                status: 400,
                text: JSON.stringify({
                  error: {
                    message: "No credits available. [ Request id: 5f2c9a ]",
                    reason: "Bad Request",
                  },
                }),
                headers: { "content-type": "application/json" },
              },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 1,
      mutations: 1,
      output: {
        error: {
          code: "no-credits",
          next: [
            { argv: ["aio", "commerce", "instance", "create", "options"] },
          ],
          details: {
            service: {
              name: "Commerce Cloud Manager",
              code: "400",
              message: "No credits available. [ Request id: 5f2c9a ]",
            },
          },
        },
      },
    });
  });

  it("never retries creation when the submission fails", () => {
    expect(
      runCli("create", [...create, "--follow"], {
        clock: true,
        routes: [
          {
            method: "post",
            url: "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org",
            responses: [transient],
          },
        ],
      })
    ).toMatchObject({
      code: 1,
      output: { error: { code: "ccm-unavailable" } },
      mutations: 1,
    });
  });
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
