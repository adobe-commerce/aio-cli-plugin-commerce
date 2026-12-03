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

import { runCli } from "../../../fixtures/cli.test-utils.ts";
import { tenant } from "../../../fixtures/commerce-cloud-manager.fixture.ts";

const target = ["--instance", tenant.serviceURLs.rest];

const create = ["--name", "new", "--type", "sandbox", "--region", "NA"];

describe("lifecycle following", () => {
  it("handles real SIGINT with exit 130 and exact identity only on stderr", () => {
    const result = runCli("get", [...target, "--follow"], {
      scenario: "interrupt",
    });

    expect(result).toMatchObject({ code: 130, stdout: "", mutations: 0 });

    expect(result.stderr).toContain(tenant.tenantId);
  });

  it("prints heartbeat progress without a terminal, not on JSON stdout", () => {
    const result = runCli("get", [...target, "--follow", "--timeout", "65s"], {
      scenario: "pending",
      clock: true,
      json: false,
    });

    expect(result.code).toBe(4);

    expect(result.stdout.match(/checked /gu)).toHaveLength(3);

    expect(result.stdout).toContain("Continue with: aio commerce instance get");
  });

  it("requires follow when an observation timeout is supplied", () => {
    expect(runCli("create", [...create, "--timeout", "1m"])).toMatchObject({
      code: 2,
      output: { error: { code: "invalid-input" } },
      requests: "",
    });
  });
});
