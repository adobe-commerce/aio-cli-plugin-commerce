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

import { readFileSync } from "node:fs";

import config from "@adobe/aio-lib-core-config";
import { describe, expect, it } from "vite-plus/test";

import { getOrgId } from "#lib/auth/session";
import { runCli, runScenario } from "#test/fixtures/cli.test-utils";
import type { Scenario } from "#test/fixtures/cli.test-utils";
import { createTestSession } from "#test/fixtures/session.test-utils";

const listing = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";

const scenarios: Scenario[] = [
  {
    name: "missing login produces a JSON authentication error",
    prepare: () => {
      config.delete("ims");
    },
    steps: [{ command: "list", args: [] }],
    expected: {
      code: 1,
      output: { error: { code: "not-logged-in" } },
      requests: "",
    },
  },
];

describe("aio session", () => {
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
      runCli("list", [], {
        routes: [
          {
            method: "get",
            url: listing,
            requestHeaders: { authorization: "Bearer selected-context-token" },
            responses: [{ status: 200, text: '{"tenants":[]}' }],
          },
        ],
      })
    ).toMatchObject({ code: 0, output: { instances: [] } });
  });

  it("does not fall back after selecting a context with no usable login", () => {
    config.set("ims.config.current", "missing");

    expect(runCli("list", [])).toMatchObject({
      code: 1,
      output: { error: { code: "not-logged-in" } },
      requests: "",
    });
  });

  it("fails without a selected organization", () => {
    config.delete("console.org");

    expect(getOrgId).toThrow("No global Console organization");
  });

  it("uses the current cached IMS login without changing global config", async () => {
    const file = String(process.env.AIO_CONFIG_FILE);
    const before = readFileSync(file, "utf-8");

    await expect(createTestSession().getSession()).resolves.toMatchObject({
      orgId: "org@AdobeOrg",
      headers: { Authorization: "Bearer test-user-token" },
    });

    expect(readFileSync(file, "utf-8")).toBe(before);
  });

  it("fails without a terminal instead of starting aio's browser login when the token expired", async () => {
    config.set("ims.contexts.cli.access_token.expiry", Date.now() - 1);

    const file = String(process.env.AIO_CONFIG_FILE);
    const before = readFileSync(file, "utf-8");

    await expect(createTestSession().getSession()).rejects.toMatchObject({
      code: "not-logged-in",
    });

    // The browser login needs `cli.bare-output` in the cli context, which is written only to start it.
    expect(readFileSync(file, "utf-8")).toBe(before);
  });
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
