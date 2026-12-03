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

import { runCli } from "#test/fixtures/cli.test-utils";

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

  it("hands no result to aio's launcher, which would pass it to flush as a timeout", () => {
    const result = runCli("where", [], { env: { NODE_NO_WARNINGS: "0" } });

    expect(result.code).toBe(0);

    expect(result.stderr).not.toMatch(/TimeoutNaNWarning/u);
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
