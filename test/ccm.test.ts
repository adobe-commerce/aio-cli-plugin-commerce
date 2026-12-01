import { describe, expect, it } from "vite-plus/test";

import { tenant } from "./ccm.fixture.ts";
import { runCli } from "./cli.test-utils.ts";

const listing = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";
const target = ["--instance", tenant.serviceURLs.rest];

describe("public CCM commands", () => {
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
          { tenantId: tenant.tenantId, state: "IN_PROGRESS", serviceURLs: {} },
        ],
      },
    });

    expect(result.requests).toContain("/tenants/owner/org%40AdobeOrg");
  });

  it("does not manufacture canonical identity from an unmanaged URL", () => {
    expect(
      runCli("get", ["--instance", "https://unmanaged.example.com"])
    ).toMatchObject({
      code: 3,
      output: { error: { code: "instance-not-found" } },
    });
  });

  it.each([
    { tenants: [tenant, tenant], code: "ambiguous-instance", exit: 1 },
    {
      tenants: [{ ...tenant, ownerId: "another@AdobeOrg" }],
      code: "ccm-org-mismatch",
      exit: 1,
    },
    {
      tenants: [{ ...tenant, state: "DEPROVISIONED" }],
      code: "instance-not-found",
      exit: 3,
    },
    {
      tenants: [{ ...tenant, userCanAccess: false }],
      code: "instance-forbidden",
      exit: 1,
    },
  ])(
    "rejects inaccessible or ambiguous selected targets: $code",
    ({ tenants, code, exit }) => {
      expect(
        runCli("get", target, {
          routes: [
            {
              method: "get",
              url: listing,
              responses: [{ status: 200, text: JSON.stringify({ tenants }) }],
            },
          ],
        })
      ).toMatchObject({ code: exit, output: { error: { code } } });
    }
  );

  it.each([
    { status: 401, code: "ccm-401", exit: 1 },
    { status: 403, code: "ccm-403", exit: 1 },
    { status: 404, code: "ccm-404", exit: 3 },
    { status: 409, code: "ccm-409", exit: 1 },
  ])(
    "preserves HTTP $status as failure, not an empty list",
    ({ status, code, exit }) => {
      expect(
        runCli("list", [], {
          routes: [{ method: "get", url: listing, responses: [{ status }] }],
        })
      ).toMatchObject({ code: exit, output: { error: { code } } });
    }
  );

  it("preserves deletion denial without exposing credentials or retrying", () => {
    expect(
      runCli("delete", [...target, "-y"], {
        routes: [
          {
            method: "delete",
            url: "https://ccm.api.commerce.adobe.com/api/v1/tenants/:id",
            responses: [
              {
                status: 403,
                text: '{"reason":"deletion-disabled","token":"test-user-token"}',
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
          code: "ccm-403",
          details: {
            status: 403,
            body: { reason: "deletion-disabled", token: "[redacted]" },
          },
        },
      },
    });
  });

  it("validates untrusted metadata responses", () => {
    expect(
      runCli("metadata", [], {
        routes: [
          {
            method: "get",
            url: "https://ccm.api.commerce.adobe.com/api/v1/metadata",
            responses: [{ status: 200, text: '{"regions":"invalid"}' }],
          },
        ],
      })
    ).toMatchObject({
      code: 1,
      output: { error: { code: "invalid-ccm-response" } },
    });
  });

  it("sends one metadata-compatible Optimizer creation request", () => {
    expect(
      runCli(
        "create",
        [
          "--name",
          "optimizer",
          "--product",
          "COMMERCE_OPTIMIZER",
          "--region",
          "NA",
          "--type",
          "sandbox",
        ],
        {
          routes: [
            {
              method: "post",
              url: listing,
              requestBody:
                '{"name":"optimizer","product":"COMMERCE_OPTIMIZER","region":"NA","type":"SANDBOX"}',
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
