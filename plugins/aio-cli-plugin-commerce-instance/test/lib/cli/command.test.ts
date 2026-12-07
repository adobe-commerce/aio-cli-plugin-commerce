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
import { tenant } from "#test/fixtures/commerce-cloud-manager.fixture";

describe("shared command runtime", () => {
  it("prints results for people on stdout, tab-separated off a terminal", () => {
    const result = runCli("list", [], { json: false });

    expect(result).toMatchObject({ code: 0, stderr: "" });

    expect(result.stdout).toBe(
      [
        [
          tenant.name,
          tenant.state,
          tenant.product,
          tenant.serviceURLs.rest,
          "no",
        ].join("\t"),
        "",
      ].join("\n")
    );
  });

  it("prints human errors only on stderr, without their details", () => {
    const result = runCli("list", [], {
      json: false,
      routes: [
        {
          method: "get",
          url: "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org",
          responses: [{ status: 403, text: '{"reason":"detail-only-value"}' }],
        },
      ],
    });

    expect(result).toMatchObject({ code: 1, stdout: "" });

    expect(result.stderr).toContain("403");

    expect(result.stderr).not.toContain("detail-only-value");
  });

  it("keeps ordinary JSON errors quiet and verbose diagnostics on stderr", () => {
    const route = {
      method: "get" as const,
      url: "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org",
      responses: [{ status: 403 }],
    };

    const quiet = runCli("list", [], { routes: [route] });
    const verbose = runCli("list", ["--verbose"], { routes: [route] });

    expect(quiet.stderr).toBe("");

    // tslog's JSON lines name the logger.
    expect(verbose.stderr).toContain('"name":"aio-commerce"');

    expect(verbose.output).toMatchObject({ error: { code: "ccm-403" } });
  });

  it("hands no result to aio's launcher, which would pass it to flush as a timeout", () => {
    const result = runCli("where", [], { env: { NODE_NO_WARNINGS: "0" } });

    expect(result.code).toBe(0);

    expect(result.stderr).not.toMatch(/TimeoutNaNWarning/u);
  });
});
