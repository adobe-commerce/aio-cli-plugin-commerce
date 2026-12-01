import config from "@adobe/aio-lib-core-config";
import { describe, expect, it } from "vite-plus/test";

import { runScenario } from "../../../fixtures/cli.test-utils.ts";
import type { Scenario } from "../../../fixtures/cli.test-utils.ts";
import { tenant } from "../../../fixtures/commerce-cloud-manager.fixture.ts";

const targetArgs = ["--instance", tenant.serviceURLs.rest];

const scenarios: Scenario[] = [
  {
    name: "where reports missing selection without login or network",
    prepare: () => {
      config.delete("ims");
    },
    steps: [{ command: "where", args: [] }],
    expected: {
      code: 0,
      output: { status: "not-selected", instance: null },
      requests: "",
    },
  },
  {
    name: "where does not accept a selector",
    steps: [{ command: "where", args: targetArgs }],
    expected: {
      code: 2,
      output: { error: { code: "invalid-input" } },
      requests: "",
    },
  },
];

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
