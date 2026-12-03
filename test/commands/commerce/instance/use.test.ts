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

import { runScenario } from "../../../fixtures/cli.test-utils.ts";
import type { Scenario } from "../../../fixtures/cli.test-utils.ts";
import { tenant } from "../../../fixtures/commerce-cloud-manager.fixture.ts";

const scenarios: Scenario[] = [
  {
    name: "selection persists globally and ignores project-local context",
    local: true,
    steps: [
      { command: "use", args: ["--instance", "https://shop.example.com/"] },
      { command: "where", args: [] },
    ],
    expected: {
      code: 0,
      output: {
        status: "selected",
        instance: {
          orgId: tenant.ownerId,
          baseUrl: "https://shop.example.com",
        },
      },
    },
  },
  {
    name: "selection dry-run does not write context",
    steps: [
      {
        command: "use",
        args: ["--instance", "https://shop.example.com", "--dry-run"],
      },
    ],
    expected: {
      code: 0,
      output: { dryRun: true },
      requests: "",
      configChanged: false,
    },
  },
  {
    name: "use without a target never reuses a saved default outside a TTY",
    prepare: () => {
      config.set("commerce.instance", {
        orgId: tenant.ownerId,
        baseUrl: "https://shop.example.com",
      });
    },
    steps: [{ command: "use", args: [] }],
    expected: {
      code: 2,
      output: { error: { code: "missing-input" } },
      requests: "",
    },
  },
  {
    name: "selection rejects IDs and names",
    steps: [{ command: "use", args: ["--instance", "tenant-id"] }],
    expected: { code: 2, output: { error: { code: "invalid-instance-url" } } },
  },
  {
    name: "selection rejects a GraphQL endpoint without writes",
    steps: [
      {
        command: "use",
        args: ["--instance", "https://shop.example.com/tenant/graphql"],
      },
    ],
    expected: {
      code: 2,
      output: { error: { code: "invalid-instance-url" } },
      configChanged: false,
      requests: "",
    },
  },
  {
    name: "selection rejects a REST resource without writes",
    steps: [
      {
        command: "use",
        args: [
          "--instance",
          "https://shop.example.com/tenant/rest/default/V1/products",
        ],
      },
    ],
    expected: {
      code: 2,
      output: { error: { code: "invalid-instance-url" } },
      configChanged: false,
      requests: "",
    },
  },
];

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
