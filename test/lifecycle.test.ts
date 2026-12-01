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
import { creationInput } from "../src/lib/lifecycle/input.ts";
import { parseTimeout, waitForTenant } from "../src/lib/lifecycle/wait.ts";
import { ccmHandlers, metadata, tenant } from "./ccm.fixture.ts";

const server = setupServer(...ccmHandlers);

describe("instance lifecycle", () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: "error" });
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  it("requires explicit region and type in noninteractive creation", async () => {
    await expect(
      creationInput(
        {
          name: "new",
          product: tenant.product,
        },
        metadata
      )
    ).rejects.toMatchObject({ code: "INPUT_REQUIRED", exitCode: 2 });
  });

  it("validates product, region and data-pack compatibility", async () => {
    await expect(
      creationInput(
        {
          name: "new",
          product: "COMMERCE_OPTIMIZER",
          type: "sandbox",
          region: "NA",
          "data-pack": "SAMPLE",
        },
        metadata
      )
    ).rejects.toMatchObject({ code: "INVALID_DATA_PACK" });

    await expect(
      creationInput(
        {
          name: "new",
          product: tenant.product,
          type: "production",
          region: "UNKNOWN",
        },
        metadata
      )
    ).rejects.toMatchObject({ code: "INVALID_CREATE_INPUT" });

    await expect(
      creationInput(
        {
          name: "new",
          product: "COMMERCE_OPTIMIZER",
          type: "sandbox",
          region: "NA",
        },
        metadata
      )
    ).resolves.toMatchObject({
      name: "new",
      product: "COMMERCE_OPTIMIZER",
      type: "SANDBOX",
      region: "NA",
    });
  });

  it.each(["20", "0s", "-1m", "infinity", "90000000h"])(
    "rejects invalid wait duration %s",
    (duration) => {
      expect(() => parseTimeout(duration)).toThrow("Invalid wait timeout");
    }
  );

  it("does not report server ERROR as successful creation", async () => {
    server.use(
      http.get(
        "https://ccm.api.commerce.adobe.com/api/v1/tenants/:id/owner/:org",
        () => HttpResponse.json({ ...tenant, state: "ERROR" })
      )
    );

    await expect(
      waitForTenant(new CcmClient(), tenant, {
        operation: "create",
        timeoutMs: 1000,
      })
    ).rejects.toMatchObject({
      code: "OPERATION_FAILED",
      details: { instance: { tenantId: tenant.tenantId } },
    });
  });

  it("waits for READY instead of treating accepted or provisioned as finished", async () => {
    let reads = 0;

    server.use(
      http.get(
        "https://ccm.api.commerce.adobe.com/api/v1/tenants/:id/owner/:org",
        () => {
          reads += 1;

          return HttpResponse.json({
            ...tenant,
            state: reads === 1 ? "IN_PROGRESS" : "READY",
          });
        }
      )
    );

    await expect(
      waitForTenant(new CcmClient(), tenant, {
        operation: "create",
        timeoutMs: 1000,
        intervalMs: 1,
      })
    ).resolves.toMatchObject({ state: "READY" });

    expect(reads).toBe(2);
  });

  it("retains the submitted identity when waiting times out", async () => {
    server.use(
      http.get(
        "https://ccm.api.commerce.adobe.com/api/v1/tenants/:id/owner/:org",
        () => HttpResponse.json({ ...tenant, state: "IN_PROGRESS" })
      )
    );

    await expect(
      waitForTenant(new CcmClient(), tenant, {
        operation: "create",
        timeoutMs: 50,
        intervalMs: 60_000,
      })
    ).rejects.toMatchObject({
      code: "WAIT_TIMEOUT",
      exitCode: 4,
      details: {
        instance: { tenantId: tenant.tenantId, state: "IN_PROGRESS" },
      },
    });
  });

  it("accepts absence after a submitted deletion, but never auth failure", async () => {
    const path =
      "https://ccm.api.commerce.adobe.com/api/v1/tenants/:id/owner/:org";

    server.use(http.get(path, () => new HttpResponse(null, { status: 404 })));

    await expect(
      waitForTenant(new CcmClient(), tenant, {
        operation: "delete",
        timeoutMs: 1000,
      })
    ).resolves.toMatchObject({ state: "DEPROVISIONED" });

    await expect(
      waitForTenant(new CcmClient(), tenant, {
        operation: "create",
        timeoutMs: 1000,
      })
    ).rejects.toMatchObject({ code: "CCM_404" });

    server.use(http.get(path, () => new HttpResponse(null, { status: 403 })));

    await expect(
      waitForTenant(new CcmClient(), tenant, {
        operation: "delete",
        timeoutMs: 1000,
      })
    ).rejects.toMatchObject({ code: "CCM_403" });
  });

  it("supports cancellation without mutating the remote operation", async () => {
    const controller = new AbortController();

    controller.abort();

    await expect(
      waitForTenant(new CcmClient(), tenant, {
        operation: "create",
        timeoutMs: 1000,
        signal: controller.signal,
      })
    ).rejects.toMatchObject({ code: "WAIT_CANCELLED", exitCode: 4 });
  });
});
