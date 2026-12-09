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
import { beforeEach, describe, expect, it } from "vite-plus/test";

import { tenant } from "#test/fixtures/ccm.fixture";
import { runCli, runScenario } from "#test/utils/cli";

import type { Scenario } from "#test/utils/cli";

const paas = ["https://shop.example.com"];

const saasUrl = tenant.serviceURLs.rest;

const saas = [saasUrl];

const listing = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";

// oxlint-disable-next-line typescript/no-unsafe-assignment -- vitest types its asymmetric matchers as any.
const timed = { durationMs: expect.any(Number) };

const scenarios: Scenario[] = [
  {
    name: "doctor performs read-only probes",
    prepare: () => {
      config.set("commerce.aliases", {
        "org@AdobeOrg": { shop: "https://shop.example.com" },
      });
    },
    steps: [
      {
        command: "doctor",
        args: ["--checks", "GraphQL,api", "https://shop.example.com"],
      },
    ],
    expected: {
      code: 0,
      output: {
        checks: [
          { name: "graphql", status: "passed" },
          { name: "api", status: "passed" },
        ],
      },
    },
  },
];

describe("doctor command", () => {
  beforeEach(() => {
    config.set("commerce.aliases", { "org@AdobeOrg": { shop: paas[0] } });
  });

  it("refuses a PaaS URL that isn't saved, before any probe", () => {
    const result = runCli("doctor", ["https://other.example.com"]);

    expect(result).toMatchObject({
      code: 2,
      output: {
        error: {
          code: "instance-not-saved",
          next: [
            {
              argv: [
                "aio",
                "commerce",
                "instance",
                "alias",
                "https://other.example.com",
                "<NAME>",
              ],
            },
          ],
        },
      },
    });

    expect(result.requests).not.toContain("other.example.com");
  });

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

  it("performs read-only probes, timing each, and reports unsupported capabilities honestly", () => {
    expect(runCli("doctor", paas)).toMatchObject({
      code: 0,
      output: {
        checks: [
          { name: "graphql", status: "passed", ...timed },
          { name: "api", status: "passed", ...timed },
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
          { name: "api", status: "skipped" },
          { name: "admin", status: "skipped" },
        ],
      },
    });
  });

  it.each([
    {
      by: "its tenant id",
      aliases: {},
      selector: saasUrl,
      word: "tenant-code",
    },
    {
      by: "its alias",
      aliases: { live: saasUrl },
      selector: saasUrl,
      word: "live",
    },
    {
      by: "the alias given",
      aliases: { live: saasUrl, prod: saasUrl },
      selector: "prod",
      word: "prod",
    },
  ])(
    "fails on an instance that is not ready, with the step that follows it by $by, before any probe",
    ({ aliases, selector, word }) => {
      config.set("commerce.aliases", { "org@AdobeOrg": aliases });

      const result = runCli("doctor", [selector], {
        routes: [
          {
            method: "get",
            url: listing,
            responses: [
              {
                status: 200,
                text: JSON.stringify({
                  tenants: [
                    { ...tenant, state: "IN_PROGRESS", serviceURLs: {} },
                  ],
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
                argv: ["aio", "commerce", "instance", "info", word, "--follow"],
              },
            ],
          },
        },
      });

      expect(result.requests).not.toContain("graphql");
    }
  );

  it("names the status a failed probe got", () => {
    const result = runCli("doctor", [...paas, "--checks", "api"], {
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
      output: {
        checks: [{ name: "api", status: "failed", ...timed }],
      },
    });

    expect(result.stdout).toContain("404");
  });
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
