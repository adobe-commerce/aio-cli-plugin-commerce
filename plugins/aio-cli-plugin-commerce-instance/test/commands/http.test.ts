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

const paas = ["--instance", "https://shop.example.com"];

const saas = ["--instance", tenant.serviceURLs.rest];

const scenarios: Scenario[] = [
  {
    name: "HTTP uses authenticated SDK transport",
    steps: [
      {
        command: "http",
        args: [
          "GET",
          "/V1/store/storeConfigs",
          "--instance",
          "https://shop.example.com",
        ],
      },
    ],
    expected: { code: 0, output: { status: 200, body: [{ id: 1 }] } },
  },
];

describe("http command", () => {
  it("uses the SDK REST prefix, store, query and forwarded IMS auth", () => {
    expect(
      runCli(
        "http",
        [
          "get",
          "/V1/orders?page=2",
          "--store",
          "en_US",
          "--instance",
          "https://shop.example.com/tenant",
        ],
        {
          routes: [
            {
              method: "get",
              url: "https://shop.example.com/tenant/rest/en_US/V1/orders",
              requestSearch: { page: "2" },
              requestHeaders: {
                authorization: "Bearer test-user-token",
                "x-api-key": "aio-cli-console-auth",
              },
              responses: [{ status: 200, text: '{"orders":[]}' }],
            },
          ],
        }
      )
    ).toMatchObject({ code: 0, output: { status: 200, body: { orders: [] } } });
  });

  it("preserves SaaS tenant prefixes and Store headers", () => {
    expect(
      runCli("http", ["GET", "orders", "--store", "fr", ...saas], {
        routes: [
          {
            method: "get",
            url: "https://na1.api.commerce.adobe.com/tenant-code/V1/orders",
            requestHeaders: { store: "fr" },
            responses: [{ status: 200, text: "[]" }],
          },
        ],
      })
    ).toMatchObject({ code: 0, output: { status: 200, body: [] } });
  });

  it("sends SaaS storefront GraphQL anonymously with an explicit Store header", () => {
    expect(
      runCli(
        "http",
        [
          "POST",
          "--graphql",
          "--store",
          "fr",
          "--data",
          "{ __typename }",
          ...saas,
        ],
        {
          routes: [
            {
              method: "post",
              url: tenant.serviceURLs.graphQL,
              requestHeaders: { authorization: null, store: "fr" },
              responses: [
                { status: 200, text: '{"data":{"__typename":"Query"}}' },
              ],
            },
          ],
        }
      )
    ).toMatchObject({ code: 0, output: { status: 200 } });
  });

  it("rejects --admin without --graphql before contacting the instance", () => {
    const result = runCli("http", ["GET", "orders", "--admin", ...saas]);

    expect(result).toMatchObject({
      code: 2,
      output: { error: { code: "invalid-request" } },
    });

    expect(result.requests).not.toContain(tenant.serviceURLs.rest);
  });

  it.each([
    "https://evil.example/x",
    "//evil.example/x",
    "/%252e%252e/x",
    "/x%2fy",
    "/x%252fy",
    "/x\\y",
  ])("rejects unsafe path %s before network access", (unsafe) => {
    expect(runCli("http", ["GET", unsafe, ...paas])).toMatchObject({
      code: 2,
      output: { error: { code: "invalid-request" } },
      requests: "",
    });
  });

  it("does not follow redirects or replay failed mutations", () => {
    expect(
      runCli("http", ["POST", "orders", "--data", "{}", ...paas], {
        routes: [
          {
            method: "post",
            url: "https://shop.example.com/rest/all/V1/orders",
            responses: [
              {
                status: 307,
                headers: { location: "https://evil.example/collect" },
              },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 1,
      output: { error: { code: "commerce-unreachable" } },
      mutations: 1,
    });
  });

  it("fails with the status and body of an HTTP error response", () => {
    expect(
      runCli("http", ["GET", "orders", ...paas], {
        routes: [
          {
            method: "get",
            url: "https://shop.example.com/rest/all/V1/orders",
            responses: [
              {
                status: 403,
                text: '{"message":"Forbidden"}',
              },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 1,
      output: {
        error: {
          code: "commerce-http-error",
          details: {
            status: 403,
            body: { message: "Forbidden" },
          },
        },
      },
    });
  });

  it.each([
    {
      kind: "JSON",
      status: 200,
      text: '{"token":"abc123","tokenExpiry":3600}',
      expected: { token: "abc123", tokenExpiry: 3600 },
    },
    { kind: "text", status: 200, text: "plain text", expected: "plain text" },
    { kind: "empty", status: 204, text: undefined, expected: null },
  ])(
    "returns a $kind body as the server sent it",
    ({ status, text, expected }) => {
      expect(
        runCli("http", ["GET", "orders", ...paas], {
          routes: [
            {
              method: "get",
              url: "https://shop.example.com/rest/all/V1/orders",
              responses: [{ status, text }],
            },
          ],
        })
      ).toMatchObject({ code: 0, output: { status, body: expected } });
    }
  );
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
