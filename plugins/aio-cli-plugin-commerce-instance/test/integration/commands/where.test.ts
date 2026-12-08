/*
 * Copyright 2026 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import config from "@adobe/aio-lib-core-config";
import { describe, expect, it } from "vite-plus/test";

import { tenant } from "#test/fixtures/ccm.fixture";
import { runScenario } from "#test/utils/cli";

import type { Scenario } from "#test/utils/cli";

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
    name: "where shows a blank organization as none selected",
    prepare: () => {
      config.set("console.org.code", " ", false);
    },
    steps: [{ command: "where", args: [] }],
    expected: { code: 0, output: { orgId: null } },
  },
  {
    name: "where does not accept a selector",
    steps: [{ command: "where", args: targetArgs }],
    expected: {
      code: 2,
      output: { error: { code: "invalid-usage" } },
      requests: "",
    },
  },
];

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
