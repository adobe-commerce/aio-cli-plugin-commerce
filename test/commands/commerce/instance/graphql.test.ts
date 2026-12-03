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

import { runCli, runScenario } from "../../../fixtures/cli.test-utils.ts";
import type { Scenario } from "../../../fixtures/cli.test-utils.ts";
import { tenant } from "../../../fixtures/commerce-cloud-manager.fixture.ts";

const paas = ["--instance", "https://shop.example.com"];

const saas = ["--instance", tenant.serviceURLs.rest];

const storeConfig = "query { storeConfig { store_code } }";

const scenarios: Scenario[] = [
  {
    name: "GraphQL executes through the shared transport",
    steps: [
      {
        command: "graphql",
        args: [
          "query { __typename }",
          "--instance",
          "https://shop.example.com",
        ],
      },
    ],
    expected: {
      code: 0,
      output: { status: 200, body: { data: { __typename: "Query" } } },
    },
  },
  {
    name: "GraphQL preview requires authentication without sending a mutation",
    prepare: () => {
      config.delete("ims");
    },
    steps: [
      {
        command: "graphql",
        args: [
          "mutation { example }",
          "--instance",
          "https://shop.example.com",
          "--dry-run",
        ],
      },
    ],
    expected: {
      code: 1,
      output: { error: { code: "not-logged-in" } },
      requests: "",
      configChanged: false,
    },
  },
];

describe("graphql command", () => {
  it("posts GraphQL to the right endpoint and fails on HTTP-200 GraphQL errors", () => {
    expect(
      runCli("graphql", ["mutation { example }", ...paas], {
        routes: [
          {
            method: "post",
            url: "https://shop.example.com/graphql",
            requestBody: '{"query":"mutation { example }"}',
            responses: [
              {
                status: 200,
                text: '{"errors":[{"message":"No access","echoed":"test-user-token"}]}',
              },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 1,
      output: {
        error: {
          code: "graphql-error",
          details: {
            status: 200,
            body: { errors: [{ message: "No access", echoed: "[redacted]" }] },
          },
        },
      },
      mutations: 1,
    });
  });

  it("queries the SaaS storefront without the IMS token or a default store", () => {
    expect(
      runCli("graphql", [storeConfig, ...saas], {
        routes: [
          {
            method: "post",
            url: tenant.serviceURLs.graphQL,
            requestHeaders: { authorization: null, store: null },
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
      output: { body: { data: { storeConfig: { store_code: "default" } } } },
    });
  });

  it("sends --admin queries to the SaaS Admin GraphQL API with the IMS token", () => {
    expect(
      runCli("graphql", ["query { __typename }", "--admin", ...saas], {
        routes: [
          {
            method: "post",
            url: `${tenant.serviceURLs.rest}/admin/graphql`,
            requestHeaders: { authorization: "Bearer test-user-token" },
            responses: [
              { status: 200, text: '{"data":{"__typename":"Query"}}' },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 0,
      output: { body: { data: { __typename: "Query" } } },
    });
  });

  it("rejects --admin for PaaS before connecting", () => {
    expect(
      runCli("graphql", ["query { __typename }", "--admin", ...paas])
    ).toMatchObject({
      code: 2,
      output: { error: { code: "invalid-request" } },
      requests: "",
    });
  });

  it("rejects a successful HTML login page as a GraphQL response", () => {
    expect(
      runCli("graphql", ["query { __typename }", ...paas], {
        routes: [
          {
            method: "post",
            url: "https://shop.example.com/graphql",
            responses: [{ status: 200, text: "<html>Sign in</html>" }],
          },
        ],
      })
    ).toMatchObject({
      code: 1,
      output: { error: { code: "invalid-graphql-response" } },
    });
  });

  it("reads a GraphQL document from the requested file", () => {
    expect(
      runCli("graphql", ["@query.graphql", ...paas], {
        files: { "query.graphql": "query { __typename }" },
        routes: [
          {
            method: "post",
            url: "https://shop.example.com/graphql",
            requestBody: '{"query":"query { __typename }"}',
            responses: [
              { status: 200, text: '{"data":{"__typename":"Query"}}' },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 0,
      output: { body: { data: { __typename: "Query" } } },
    });
  });

  it("fails safely when a requested input file is missing", () => {
    expect(runCli("graphql", ["@missing.graphql", ...paas])).toMatchObject({
      code: 2,
      output: { error: { code: "invalid-request" } },
      requests: "",
    });
  });
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
