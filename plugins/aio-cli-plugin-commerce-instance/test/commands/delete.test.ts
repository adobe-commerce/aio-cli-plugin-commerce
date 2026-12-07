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

import { runScenario } from "#test/fixtures/cli.test-utils";
import { tenant } from "#test/fixtures/commerce-cloud-manager.fixture";

import type { Scenario } from "#test/fixtures/cli.test-utils";

const targetArgs = [tenant.serviceURLs.rest];

const scenarios: Scenario[] = [
  {
    name: "deletion without a terminal never deletes the saved instance, even with --yes",
    prepare: () => {
      config.set("commerce.instance", {
        orgId: tenant.ownerId,
        baseUrl: tenant.serviceURLs.rest,
        type: "saas",
        tenantId: "tenant-code",
        region: "na1",
        environment: "prod",
      });
    },
    steps: [{ command: "delete", args: ["--yes"] }],
    expected: {
      code: 2,
      output: { error: { code: "missing-input" } },
      requests: "",
    },
  },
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
      output: { outcome: "accepted", instance: { state: "ready" } },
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
        outcome: "deleted",
        instance: { state: "deprovisioned" },
      },
      mutations: 1,
      configChanged: false,
    },
  },
];

describe("delete command", () => {
  const saas = {
    orgId: tenant.ownerId,
    baseUrl: tenant.serviceURLs.rest,
    type: "saas",
    tenantId: "tenant-code",
    region: "na1",
    environment: "prod",
  };

  it("clears the global selection of the instance it deletes", () => {
    const result = runScenario({
      prepare: () => {
        config.set("commerce.instance", saas);
      },
      steps: [{ command: "delete", args: [...targetArgs, "--yes"] }],
    });

    expect(result).toMatchObject({
      code: 0,
      mutations: 1,
      configChanged: true,
    });

    config.reload();

    expect(config.get("commerce.instance", "global")).toBeUndefined();
  });

  it("removes the .aio binding of the instance it deletes, not the global selection", () => {
    const result = runScenario({
      prepare: () => {
        config.set("commerce.instance", {
          orgId: tenant.ownerId,
          baseUrl: "https://shop.example.com",
          type: "paas",
        });
      },
      steps: [
        {
          command: "delete",
          args: [...targetArgs, "--yes"],
          files: { ".aio": JSON.stringify({ commerce: { instance: saas } }) },
        },
        { command: "where", args: [] },
      ],
    });

    expect(result).toMatchObject({
      code: 0,
      mutations: 1,
      configChanged: false,
      output: {
        instance: { baseUrl: "https://shop.example.com", source: "global" },
      },
    });
  });
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
