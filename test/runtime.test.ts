import config from "@adobe/aio-lib-core-config";
import { CANCEL_SYMBOL } from "@clack/prompts";
import { describe, expect, it } from "vite-plus/test";

import { canPrompt, promptValue } from "#source/lib/cli/interaction";

import { runCli } from "./cli.test-utils.ts";

const target = ["--instance", "https://shop.example.com"];
const request = ["GET", "store/storeConfigs", ...target];

describe("interaction policy", () => {
  it.each([
    [false, false, false, false, false],
    [false, true, false, false, false],
    [true, false, false, false, false],
    [true, true, false, false, true],
    [false, false, true, false, false],
    [false, true, true, false, false],
    [true, false, true, false, false],
    [true, true, true, false, false],
    [false, false, false, true, false],
    [false, true, false, true, false],
    [true, false, false, true, false],
    [true, true, false, true, false],
    [false, false, true, true, false],
    [false, true, true, true, false],
    [true, false, true, true, false],
    [true, true, true, true, false],
  ])(
    "gates stdin=%s stdout=%s json=%s CI=%s",
    (stdin, stdout, json, ci, expected) => {
      expect(canPrompt({ stdin, stdout, json, ci })).toBe(expected);
    }
  );

  it("turns clack cancellation into silent exit 130", () => {
    expect(() => promptValue(CANCEL_SYMBOL)).toThrow(
      expect.objectContaining({
        exitCode: 130,
        message: "",
        hint: "",
      })
    );
  });
});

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

  it("uses the current IMS context instead of the cli context", () => {
    config.set("ims.config.current", "selected");

    config.set("ims.contexts.selected", {
      env: "prod",
      access_token: {
        token: "selected-context-token",
        expiry: Date.now() + 3_600_000,
      },
    });

    expect(
      runCli("http", request, {
        env: { TEST_EXPECT_TOKEN: "selected-context-token" },
      })
    ).toMatchObject({ code: 0, output: { body: { authenticated: true } } });
  });

  it("does not fall back after selecting a context with no usable login", () => {
    config.set("ims.config.current", "missing");

    expect(runCli("http", request)).toMatchObject({
      code: 1,
      output: { error: { code: "not-logged-in" } },
      requests: "",
    });
  });

  it.each([
    { command: "http", args: ["POST", "orders", ...target] },
    { command: "graphql", args: ["mutation { example }", ...target] },
  ])(
    "authenticates $command previews without sending them",
    ({ command, args }) => {
      expect(runCli(command, [...args, "--dry-run"])).toMatchObject({
        code: 0,
        output: {
          dryRun: true,
          target: { instance: { id: null, name: null } },
          changes: [{ action: "request" }],
        },
        requests: "",
        configChanged: false,
        mutations: 0,
      });

      config.delete("ims");

      expect(runCli(command, [...args, "--dry-run"])).toMatchObject({
        code: 1,
        output: { error: { code: "not-logged-in" } },
        requests: "",
      });
    }
  );

  it("names the exact global config file in a local context preview", () => {
    expect(runCli("use", [...target, "--dry-run"])).toMatchObject({
      code: 0,
      output: {
        target: { file: process.env.AIO_CONFIG_FILE },
        changes: [{ action: "select", resource: "commerce.instance" }],
      },
      configChanged: false,
    });
  });
});
