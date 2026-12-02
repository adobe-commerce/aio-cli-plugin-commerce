import { describe, expect, it } from "vite-plus/test";

import { runCli } from "../../fixtures/cli.test-utils.ts";

describe("shared command runtime", () => {
  it("sends human errors and details only to stderr", () => {
    const result = runCli("list", [], { json: false, scenario: "forbidden" });

    expect(result).toMatchObject({ code: 1, stdout: "" });

    expect(result.stderr).toContain("CCM rejected the request");

    expect(result.stderr).toContain("Verify organization permissions");

    expect(result.stderr).toContain('"status": 403');
  });

  it("keeps ordinary JSON errors quiet and verbose diagnostics masked on stderr", () => {
    const route = {
      method: "get" as const,
      url: "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org",
      responses: [
        {
          status: 403,
          text: JSON.stringify({
            token: "hidden",
            apiKey: "hidden",
            clientSecret: "hidden",
            message: "test-user-token",
          }),
        },
      ],
    };

    const quiet = runCli("list", [], { routes: [route] });
    const verbose = runCli("list", ["--verbose"], { routes: [route] });

    expect(quiet.stderr).toBe("");

    expect(verbose.stderr).toContain("Command failed");

    expect(`${verbose.stdout}${verbose.stderr}`).not.toMatch(
      /hidden|test-user-token/u
    );

    expect(verbose.output).toMatchObject({ error: { code: "ccm-403" } });
  });

  it("honors DEBUG for stderr diagnostics", () => {
    expect(
      runCli("list", [], {
        scenario: "forbidden",
        env: { DEBUG: "aio-commerce" },
      }).stderr
    ).toContain("Command failed");
  });
});
