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

import { describe, expect, it } from "vite-plus/test";

import { runScenario } from "../../../fixtures/cli.test-utils.ts";
import type { Scenario } from "../../../fixtures/cli.test-utils.ts";
import { tenant } from "../../../fixtures/commerce-cloud-manager.fixture.ts";

const targetArgs = ["--instance", tenant.serviceURLs.rest];

const scenarios: Scenario[] = [
  {
    name: "deletion dry-run does not confirm or DELETE",
    steps: [{ command: "delete", args: [...targetArgs, "--dry-run"] }],
    expected: {
      code: 0,
      output: { dryRun: true, target: { instance: { id: tenant.tenantId } } },
      mutations: 0,
      configChanged: false,
    },
  },
  {
    name: "deletion requires explicit noninteractive confirmation",
    steps: [{ command: "delete", args: targetArgs }],
    expected: {
      code: 2,
      output: { error: { code: "confirmation-required" } },
      mutations: 0,
    },
  },
  {
    name: "deletion with yes submits exactly one request",
    steps: [{ command: "delete", args: [...targetArgs, "--yes"] }],
    expected: {
      code: 0,
      output: { accepted: true, completed: false },
      mutations: 1,
      configChanged: false,
    },
  },
  {
    name: "deletion waits for accepted exact-resource disappearance",
    steps: [
      {
        command: "delete",
        args: [...targetArgs, "--yes", "--follow", "--timeout", "1s"],
        scenario: "delete-wait",
      },
    ],
    expected: {
      code: 0,
      output: {
        accepted: true,
        completed: true,
        instance: { state: "DEPROVISIONED" },
      },
      mutations: 1,
      configChanged: false,
    },
  },
];

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
