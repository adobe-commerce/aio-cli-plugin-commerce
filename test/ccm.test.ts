import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
} from "vite-plus/test";

import { CcmClient } from "../src/lib/ccm/client.ts";
import { adminDestination } from "../src/lib/ccm/navigation.ts";
import { ccmHandlers, metadata, tenant } from "./ccm.fixture.ts";

const server = setupServer(...ccmHandlers);

describe("public CCM adapter", () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: "error" });
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  it("uses the user-token public owner-scoped listing and preserves pending tenants", async () => {
    server.use(
      http.get(
        "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org",
        ({ request, params }) => {
          expect(params.org).toBe(tenant.ownerId);

          expect(request.headers.get("authorization")).toBe(
            "Bearer test-user-token"
          );

          expect(request.headers.get("x-gw-ims-ownerorg")).toBeNull();

          return HttpResponse.json({
            tenants: [{ ...tenant, state: "IN_PROGRESS", serviceURLs: {} }],
          });
        }
      )
    );

    await expect(new CcmClient().list()).resolves.toMatchObject({
      tenants: [
        { tenantId: tenant.tenantId, state: "IN_PROGRESS", serviceURLs: {} },
      ],
    });
  });

  it("matches exact canonical URLs instead of manufacturing tenant IDs", async () => {
    await expect(
      new CcmClient().find(tenant.serviceURLs.rest)
    ).resolves.toMatchObject({
      tenantId: tenant.tenantId,
    });

    await expect(
      new CcmClient().find("https://unmanaged.example.com")
    ).rejects.toMatchObject({
      code: "INSTANCE_NOT_FOUND",
      exitCode: 3,
    });
  });

  it("rejects ambiguity and resources from another org", async () => {
    const path = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";

    server.use(
      http.get(path, () => HttpResponse.json({ tenants: [tenant, tenant] }))
    );

    await expect(
      new CcmClient().find(tenant.serviceURLs.rest)
    ).rejects.toMatchObject({
      code: "AMBIGUOUS_INSTANCE",
    });

    server.use(
      http.get(path, () =>
        HttpResponse.json({
          tenants: [{ ...tenant, ownerId: "another@AdobeOrg" }],
        })
      )
    );

    await expect(new CcmClient().list()).rejects.toMatchObject({
      code: "CCM_ORG_MISMATCH",
    });
  });

  it("rejects deprovisioned defaults rather than resolving another target", async () => {
    server.use(
      http.get(
        "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org",
        () =>
          HttpResponse.json({
            tenants: [{ ...tenant, state: "DEPROVISIONED" }],
          })
      )
    );

    await expect(
      new CcmClient().find(tenant.serviceURLs.rest)
    ).rejects.toMatchObject({ code: "INSTANCE_NOT_FOUND", exitCode: 3 });
  });

  it.each([401, 403, 404, 409])(
    "preserves HTTP %s as a failure, not an empty list",
    async (status) => {
      server.use(
        http.get(
          "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org",
          () => HttpResponse.json({ error: "secret detail" }, { status })
        )
      );

      await expect(new CcmClient().list()).rejects.toMatchObject({
        code: `CCM_${status}`,
      });
    }
  );

  it("preserves deletion denial details without exposing credentials", async () => {
    server.use(
      http.delete("https://ccm.api.commerce.adobe.com/api/v1/tenants/:id", () =>
        HttpResponse.json(
          { reason: "deletion-disabled", token: "test-user-token" },
          { status: 403 }
        )
      )
    );

    await expect(new CcmClient().delete(tenant.tenantId)).rejects.toMatchObject(
      {
        code: "CCM_403",
        details: {
          status: 403,
          body: { reason: "deletion-disabled", token: "[redacted]" },
        },
      }
    );
  });

  it("validates response payloads rather than asserting untrusted JSON types", async () => {
    server.use(
      http.get("https://ccm.api.commerce.adobe.com/api/v1/metadata", () =>
        HttpResponse.json({ regions: "invalid" })
      )
    );

    await expect(new CcmClient().metadata()).rejects.toMatchObject({
      code: "INVALID_CCM_RESPONSE",
    });
  });

  it("sends a single creation request with the metadata-compatible payload", async () => {
    const requestBody = {
      name: "optimizer",
      product: "COMMERCE_OPTIMIZER" as const,
      region: "NA",
      type: "SANDBOX",
    };

    server.use(
      http.post(
        "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org",
        async ({ request }) => {
          await expect(request.json()).resolves.toStrictEqual(requestBody);

          return HttpResponse.json({
            ...tenant,
            ...requestBody,
            serviceURLs: {},
          });
        }
      )
    );

    await expect(new CcmClient().metadata()).resolves.toStrictEqual(metadata);

    await expect(new CcmClient().create(requestBody)).resolves.toMatchObject({
      name: "optimizer",
      product: "COMMERCE_OPTIMIZER",
    });
  });

  it("constructs an authorized Admin destination, not Admin Console or the POC endpoint", () => {
    expect(adminDestination(tenant)).toBe(
      "https://experience.adobe.com/#/@org%40AdobeOrg/commerce/cloud-service/admin/tenant-code"
    );

    expect(() =>
      adminDestination({
        ...tenant,
        product: "COMMERCE_OPTIMIZER",
      })
    ).toThrow("does not advertise a Commerce Admin");
  });
});
