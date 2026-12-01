import { describe, expect, it } from "vite-plus/test";

import { tenant } from "./ccm.fixture.ts";
import { runCli } from "./cli.test-utils.ts";

const paas = ["--instance", "https://shop.example.com"];
const saas = ["--instance", tenant.serviceURLs.rest];
const listing = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";

describe("Commerce request commands", () => {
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

  it("redacts sensitive response fields and known credentials", () => {
    expect(
      runCli("http", ["GET", "orders", ...paas], {
        routes: [
          {
            method: "get",
            url: "https://shop.example.com/rest/all/V1/orders",
            responses: [
              {
                status: 403,
                text: '{"token":"secret","message":"test-user-token"}',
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
            body: { token: "[redacted]", message: "[redacted]" },
          },
        },
      },
    });
  });

  it.each([
    { status: 200, text: "plain text", expected: "plain text" },
    { status: 204, text: undefined, expected: null },
  ])("returns non-JSON and empty bodies", ({ status, text, expected }) => {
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
          { name: "admin", status: "unsupported" },
          { name: "assets", status: "unsupported" },
        ],
      },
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
        error: {
          code: "doctor-failed",
          details: {
            checks: [
              { status: "failed" },
              { status: "unsupported" },
              { status: "unsupported" },
              { status: "unsupported" },
            ],
          },
        },
      },
    });
  });

  it("rejects invalid check names before connecting", () => {
    expect(
      runCli("doctor", [...paas, "--checks", "graphql,bad"])
    ).toMatchObject({
      code: 2,
      output: { error: { code: "invalid-checks" } },
      requests: "",
    });
  });
});
