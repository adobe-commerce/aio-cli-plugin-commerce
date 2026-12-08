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

import { tenant } from "#test/fixtures/ccm.fixture";
import { runCli } from "#test/utils/cli";

describe("shared command runtime", () => {
  it("hands no result to aio's launcher, which would pass it to flush as a timeout", () => {
    const result = runCli("where", [], { env: { NODE_NO_WARNINGS: "0" } });

    expect(result.code).toBe(0);

    expect(result.stderr).not.toMatch(/TimeoutNaNWarning/u);
  });

  it.each([
    {
      command: "list",
      args: ["--product", "ACCS", "--state", "Ready,IN_PROGRESS"],
      output: { instances: [{ tenantId: tenant.tenantId }] },
    },
    {
      command: "create",
      args: [
        "--name",
        "new",
        "--product",
        "ACCS",
        "-e",
        "SANDBOX",
        "--region",
        "NA",
        "--cloud-provider",
        "awS",
        "--data-pack",
        "ADOBE_STORE",
        "--dry-run",
      ],
      output: {
        changes: [
          {
            request: {
              product: "COMMERCE_AS_A_CLOUD_SERVICE",
              type: "SANDBOX",
              region: "NA",
              cloudProvider: "AWS",
              dataPack: { code: "ADOBE_STORE" },
            },
          },
        ],
      },
    },
  ])(
    "takes the words of $command's flags in any case and as the output shows them",
    ({ command, args, output }) => {
      expect(runCli(command, args)).toMatchObject({ code: 0, output });
    }
  );
});
