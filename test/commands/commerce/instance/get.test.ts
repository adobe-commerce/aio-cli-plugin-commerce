import { describe, expect, it } from "vite-plus/test";

import { runCli, runScenario } from "../../../fixtures/cli.test-utils.ts";
import type { Scenario } from "../../../fixtures/cli.test-utils.ts";
import { tenant } from "../../../fixtures/commerce-cloud-manager.fixture.ts";

const target = ["--instance", tenant.serviceURLs.rest];

const targetArgs = ["--instance", tenant.serviceURLs.rest];

const scenarios: Scenario[] = [
  {
    name: "get resolves the authorized canonical resource",
    steps: [{ command: "get", args: targetArgs }],
    expected: { code: 0, output: { instance: { tenantId: tenant.tenantId } } },
  },
];

describe("get command", () => {
  it("reads pending status once successfully without follow", () => {
    expect(runCli("get", target, { scenario: "pending" })).toMatchObject({
      code: 0,
      output: { instance: { state: "IN_PROGRESS" } },
      stderr: "",
    });
  });
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
