import { describe, expect, it } from "vite-plus/test";

import { runCli } from "../../../fixtures/cli.test-utils.ts";
import { tenant } from "../../../fixtures/commerce-cloud-manager.fixture.ts";

const target = ["--instance", tenant.serviceURLs.rest];

const create = ["--name", "new", "--type", "sandbox", "--region", "NA"];

describe("lifecycle following", () => {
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

  it("requires follow when an observation timeout is supplied", () => {
    expect(runCli("create", [...create, "--timeout", "1m"])).toMatchObject({
      code: 2,
      output: { error: { code: "invalid-input" } },
      requests: "",
    });
  });
});
