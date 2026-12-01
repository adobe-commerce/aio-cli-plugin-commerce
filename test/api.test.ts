import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
} from "vite-plus/test";

import { parseChecks, runDoctor } from "../src/lib/api/doctor.ts";
import { executeRequest, readInput } from "../src/lib/api/request.ts";

const server = setupServer();

describe("Commerce API", () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: "error" });
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  describe("Commerce requests", () => {
    it("uses the SDK REST prefix, store, query and forwarded IMS auth", async () => {
      server.use(
        http.get(
          "https://shop.example.com/tenant/rest/en_US/V1/orders",
          ({ request }) => {
            const url = new URL(request.url);

            return HttpResponse.json({
              query: url.searchParams.get("page"),
              authenticated:
                request.headers.get("authorization") ===
                "Bearer test-user-token",
              hasClientId: Boolean(request.headers.get("x-api-key")),
            });
          }
        )
      );

      await expect(
        executeRequest({
          baseUrl: "https://shop.example.com/tenant",
          method: "get",
          path: "/V1/orders?page=2",
          store: "en_US",
        })
      ).resolves.toStrictEqual({
        status: 200,
        body: { query: "2", authenticated: true, hasClientId: true },
      });
    });

    it("preserves SaaS tenant prefixes and store header", async () => {
      server.use(
        http.get(
          "https://api.commerce.adobe.com/tenant/V1/orders",
          ({ request }) =>
            HttpResponse.json({ store: request.headers.get("store") })
        )
      );

      await expect(
        executeRequest({
          baseUrl: "https://api.commerce.adobe.com/tenant",
          method: "GET",
          path: "orders",
          store: "fr",
        })
      ).resolves.toStrictEqual({ status: 200, body: { store: "fr" } });
    });

    it("posts GraphQL to the GraphQL endpoint and fails on GraphQL errors", async () => {
      server.use(
        http.post("https://shop.example.com/graphql", async ({ request }) => {
          const body = await request.json();

          return HttpResponse.json({
            errors: [{ message: "No access", echoed: "test-user-token" }],
            body,
          });
        })
      );

      await expect(
        executeRequest({
          baseUrl: "https://shop.example.com",
          method: "POST",
          graphql: true,
          data: "mutation { example }",
        })
      ).rejects.toMatchObject({
        code: "GRAPHQL_ERROR",
        details: {
          status: 200,
          body: {
            errors: [{ message: "No access", echoed: "[redacted]" }],
            body: { query: "mutation { example }" },
          },
        },
      });
    });

    it("rejects unsafe paths, unsupported methods and does not send previews", async () => {
      await Promise.all(
        [
          "https://evil.example/x",
          "//evil.example/x",
          "/%252e%252e/x",
          "/x%2fy",
          "/x%252fy",
          "/x\\y",
        ].map(async (path) => {
          await expect(
            executeRequest({
              baseUrl: "https://shop.example.com",
              method: "GET",
              path,
            })
          ).rejects.toMatchObject({ code: "INVALID_REQUEST" });
        })
      );

      await expect(
        executeRequest({
          baseUrl: "https://shop.example.com",
          method: "TRACE",
          path: "x",
        })
      ).rejects.toMatchObject({ code: "INVALID_REQUEST" });

      await expect(
        executeRequest({
          baseUrl: "https://shop.example.com",
          method: "POST",
          graphql: true,
          data: "mutation { write }",
          dryRun: true,
        })
      ).resolves.toMatchObject({ dryRun: true, graphql: true });
    });

    it("does not follow redirects or replay a failed mutation", async () => {
      let attempts = 0;

      server.use(
        http.post("https://shop.example.com/rest/all/V1/orders", () => {
          attempts += 1;

          return HttpResponse.redirect("https://evil.example/collect", 307);
        })
      );

      await expect(
        executeRequest({
          baseUrl: "https://shop.example.com",
          method: "POST",
          path: "orders",
          data: "{}",
        })
      ).rejects.toMatchObject({ code: "COMMERCE_UNREACHABLE" });

      expect(attempts).toBe(1);
    });

    it("redacts sensitive response fields and returns non-JSON responses", async () => {
      server.use(
        http.get("https://shop.example.com/rest/all/V1/orders", () =>
          HttpResponse.json(
            { token: "secret", message: "test-user-token" },
            { status: 403 }
          )
        )
      );

      await expect(
        executeRequest({
          baseUrl: "https://shop.example.com",
          method: "GET",
          path: "orders",
        })
      ).rejects.toMatchObject({
        code: "COMMERCE_HTTP_ERROR",
        details: {
          status: 403,
          body: { token: "[redacted]", message: "[redacted]" },
        },
      });

      server.use(
        http.get(
          "https://shop.example.com/rest/all/V1/orders",
          () => new HttpResponse("plain text")
        )
      );

      await expect(
        executeRequest({
          baseUrl: "https://shop.example.com",
          method: "GET",
          path: "orders",
        })
      ).resolves.toStrictEqual({ status: 200, body: "plain text" });
    });

    it("rejects a successful HTML login page instead of reporting GraphQL health", async () => {
      server.use(
        http.post(
          "https://shop.example.com/graphql",
          () => new HttpResponse("<html>Sign in</html>")
        )
      );

      await expect(
        executeRequest({
          baseUrl: "https://shop.example.com",
          method: "POST",
          graphql: true,
          data: "query { __typename }",
        })
      ).rejects.toMatchObject({
        code: "INVALID_GRAPHQL_RESPONSE",
        details: { status: 200 },
      });
    });

    it("reads literal and @file input", async () => {
      await expect(readInput("query { __typename }")).resolves.toBe(
        "query { __typename }"
      );

      await expect(readInput("@test/api.test.ts")).resolves.toContain(
        "Commerce requests"
      );

      await expect(readInput("@")).rejects.toMatchObject({
        code: "INVALID_REQUEST",
      });
    });
  });

  describe("doctor", () => {
    it("uses only an advertised admin endpoint without credentials", async () => {
      server.use(
        http.head(
          "https://admin.example.com/manage",
          ({ request }) =>
            new HttpResponse(null, {
              status: request.headers.has("authorization") ? 500 : 302,
              headers: { location: "https://login.example.com" },
            })
        )
      );

      const result = await runDoctor(
        {
          baseUrl: "https://shop.example.com",
          tenant: {
            tenantId: "1",
            ownerId: "org@AdobeOrg",
            name: "test",
            code: "test",
            state: "READY",
            product: "COMMERCE_AS_A_CLOUD_SERVICE",
            serviceURLs: { admin: "https://admin.example.com/manage" },
          },
        },
        parseChecks("admin")
      );

      expect(result.checks[0]).toMatchObject({
        name: "admin",
        status: "passed",
      });
    });

    it("runs read-only probes and reports unsupported capabilities honestly", async () => {
      server.use(
        http.post("https://shop.example.com/graphql", async ({ request }) => {
          const body = await request.json();

          return HttpResponse.json({ data: { __typename: body } });
        }),
        http.get(
          "https://shop.example.com/rest/all/V1/store/storeConfigs",
          () => HttpResponse.json([])
        )
      );

      const result = await runDoctor(
        { baseUrl: "https://shop.example.com" },
        parseChecks()
      );

      expect(
        result.checks.map(({ name, status }) => ({ name, status }))
      ).toStrictEqual([
        { name: "graphql", status: "passed" },
        { name: "rest", status: "passed" },
        { name: "admin", status: "unsupported" },
        { name: "assets", status: "unsupported" },
      ]);
    });

    it("distinguishes actual failures from unsupported Optimizer capabilities", async () => {
      server.use(
        http.post("https://api.commerce.adobe.com/tenant/graphql", () =>
          HttpResponse.json({ errors: [{ message: "denied" }] })
        )
      );

      const target = {
        baseUrl: "https://api.commerce.adobe.com/tenant",
        tenant: {
          tenantId: "1",
          ownerId: "org@AdobeOrg",
          name: "test",
          code: "test",
          state: "READY",
          product: "COMMERCE_OPTIMIZER" as const,
          serviceURLs: {
            graphQL: "https://api.commerce.adobe.com/tenant/graphql",
            admin: "https://admin.example.com",
          },
        },
      };

      const result = await runDoctor(target, parseChecks());

      expect(result.checks.map(({ status }) => status)).toStrictEqual([
        "failed",
        "unsupported",
        "unsupported",
        "unsupported",
      ]);

      expect(() => parseChecks("graphql,bad")).toThrow(
        "Invalid or duplicate doctor checks."
      );
    });
  });
});
