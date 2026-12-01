import { describe, expect, it } from "vite-plus/test";

import { tenant } from "./ccm.fixture.ts";
import { runCli } from "./cli.test-utils.ts";
import type { FixtureRoute } from "./http.fixture.ts";

const target = ["--instance", tenant.serviceURLs.rest];

const create = ["--name", "new", "--type", "sandbox", "--region", "NA"];

const detail =
  "https://ccm.api.commerce.adobe.com/api/v1/tenants/:id/owner/:org";

const ready = { status: 200, text: JSON.stringify(tenant) };

const pending = {
  status: 200,
  text: JSON.stringify({ ...tenant, state: "IN_PROGRESS" }),
};

const transient = { status: 503, headers: { "retry-after": "0" } };

describe("lifecycle commands", () => {
  it("reads pending status once successfully without follow", () => {
    expect(runCli("get", target, { scenario: "pending" })).toMatchObject({
      code: 0,
      output: { instance: { state: "IN_PROGRESS" } },
      stderr: "",
    });
  });

  it("returns the latest submitted identity, not an error, on timeout", () => {
    expect(
      runCli("create", [...create, "--follow", "--timeout", "10s"], {
        scenario: "pending",
        clock: true,
      })
    ).toMatchObject({
      code: 4,
      output: {
        accepted: true,
        completed: false,
        timedOut: true,
        instance: { tenantId: tenant.tenantId, state: "IN_PROGRESS" },
      },
      mutations: 1,
      configChanged: false,
      stderr: "",
    });
  });

  it("defaults follow to five minutes instead of waiting for a later completion", () => {
    expect(
      runCli("get", [...target, "--follow"], {
        scenario: "default-timeout",
        clock: true,
      })
    ).toMatchObject({
      code: 4,
      output: { timedOut: true, instance: { state: "IN_PROGRESS" } },
    });
  });

  it("follows status to a terminal state with a single JSON document", () => {
    expect(runCli("get", [...target, "--follow"])).toMatchObject({
      code: 0,
      output: { completed: true, instance: { state: "READY" } },
      stderr: "",
    });
  });

  it("reports failed operations rather than readiness", () => {
    expect(
      runCli("create", [...create, "--follow"], {
        routes: [
          {
            method: "get",
            url: detail,
            responses: [
              {
                status: 200,
                text: JSON.stringify({ ...tenant, state: "ERROR" }),
              },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 1,
      output: {
        error: {
          code: "operation-failed",
          details: { instance: { tenantId: tenant.tenantId } },
        },
      },
      mutations: 1,
    });
  });

  it("stops after three consecutive read retries and preserves service codes", () => {
    const result = runCli("get", [...target, "--follow"], {
      clock: true,
      routes: [
        {
          method: "get",
          url: detail,
          responses: [
            pending,
            {
              ...transient,
              text: JSON.stringify({
                code: "SERVICE_BUSY",
                hint: "Try later.",
              }),
            },
          ],
        },
      ],
    });

    expect(result).toMatchObject({
      code: 1,
      output: { error: { code: "SERVICE_BUSY", hint: "Try later." } },
      mutations: 0,
    });

    expect(
      result.requests.match(/GET .*\/tenants\/[^/]+\/owner\//gu)
    ).toHaveLength(5);
  });

  it("resets the consecutive retry budget after a successful read", () => {
    expect(
      runCli("get", [...target, "--follow", "--timeout", "2m"], {
        clock: true,
        routes: [
          {
            method: "get",
            url: detail,
            responses: [
              pending,
              transient,
              transient,
              transient,
              pending,
              transient,
              transient,
              transient,
              ready,
            ],
          },
        ],
      })
    ).toMatchObject({ code: 0, output: { completed: true } });
  });

  it.each([
    [401, 1],
    [403, 1],
    [404, 3],
  ])(
    "does not retry HTTP %s or mistake it for completed status",
    (status, exitCode) => {
      const result = runCli("get", [...target, "--follow"], {
        clock: true,
        routes: [
          { method: "get", url: detail, responses: [pending, { status }] },
        ],
      });

      expect(result.code).toBe(exitCode);

      expect(
        result.requests.match(/GET .*\/tenants\/[^/]+\/owner\//gu)
      ).toHaveLength(2);
    }
  );

  it.each<FixtureRoute["responses"][number]>([
    { status: 429, headers: { "retry-after": "0" } },
    { status: 200, networkError: true },
  ])("retries transient external read failures", (failure) => {
    expect(
      runCli("get", [...target, "--follow"], {
        clock: true,
        routes: [
          { method: "get", url: detail, responses: [pending, failure, ready] },
        ],
      })
    ).toMatchObject({ code: 0, output: { completed: true } });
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
      output: { error: { code: "ccm-503" } },
      mutations: 1,
    });
  });

  it("can follow accepted deletion of an instance that was already in ERROR", () => {
    expect(
      runCli("delete", [...target, "-y", "--follow"], {
        routes: [
          {
            method: "get",
            url: detail,
            responses: [
              {
                status: 200,
                text: JSON.stringify({ ...tenant, state: "ERROR" }),
              },
              {
                status: 200,
                text: JSON.stringify({ ...tenant, state: "DEPROVISIONED" }),
              },
            ],
          },
        ],
      })
    ).toMatchObject({
      code: 0,
      mutations: 1,
      output: { completed: true, instance: { state: "DEPROVISIONED" } },
    });
  });

  it("handles real SIGINT with exit 130 and exact identity only on stderr", () => {
    const result = runCli("get", [...target, "--follow"], {
      scenario: "interrupt",
    });

    expect(result).toMatchObject({ code: 130, stdout: "", mutations: 0 });

    expect(result.stderr).toContain(tenant.tenantId);
  });

  it("prints heartbeat progress without a terminal, not on JSON stdout", () => {
    const result = runCli("get", [...target, "--follow", "--timeout", "65s"], {
      scenario: "pending",
      clock: true,
      json: false,
    });

    expect(result.code).toBe(4);

    expect(result.stdout.match(/checked /gu)).toHaveLength(3);

    expect(result.stdout).toContain("Continue with: aio commerce instance get");
  });

  it.each(["20", "0s", "-1m", "infinity", "90000000h"])(
    "rejects invalid duration %s before connecting",
    (duration) => {
      expect(
        runCli("create", [...create, "--follow", "--timeout", duration])
      ).toMatchObject({
        code: 2,
        output: { error: { code: "invalid-timeout" } },
        requests: "",
      });
    }
  );

  it("requires follow when an observation timeout is supplied", () => {
    expect(runCli("create", [...create, "--timeout", "1m"])).toMatchObject({
      code: 2,
      output: { error: { code: "invalid-input" } },
      requests: "",
    });
  });
});
