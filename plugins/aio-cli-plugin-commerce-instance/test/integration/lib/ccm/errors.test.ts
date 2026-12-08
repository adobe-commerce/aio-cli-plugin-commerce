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

const listing = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";

const target = [tenant.serviceURLs.rest];

const refuseCreation = (contentType: string) =>
  runCli(
    "create",
    ["--name", "new", "--environment", "sandbox", "--region", "na"],
    {
      routes: [
        {
          method: "post",
          url: listing,
          responses: [
            {
              status: 400,
              text: "No available AWS cell found in region NA",
              headers: { "content-type": contentType },
            },
          ],
        },
      ],
    }
  );

describe("Commerce Cloud Manager errors", () => {
  it.each([
    { status: 401, code: "ccm-unauthorized", exit: 1 },
    { status: 403, code: "ccm-forbidden", exit: 1 },
    { status: 404, code: "ccm-not-found", exit: 3 },
    { status: 409, code: "ccm-rejected", exit: 1 },
  ])(
    "preserves HTTP $status as failure, not an empty list",
    ({ status, code, exit }) => {
      expect(
        runCli("list", [], {
          routes: [{ method: "get", url: listing, responses: [{ status }] }],
        })
      ).toMatchObject({ code: exit, output: { error: { code } } });
    }
  );

  it("keeps the message of a text/plain error body", () => {
    expect(refuseCreation("text/plain")).toMatchObject({
      code: 1,
      output: {
        error: {
          code: "ccm-rejected",
          details: {
            service: { message: "No available AWS cell found in region NA" },
          },
        },
      },
    });
  });

  it("drops an error body of another content type", () => {
    const result = refuseCreation("text/html");

    expect(result).toMatchObject({
      code: 1,
      output: { error: { code: "ccm-rejected" } },
    });

    expect(result.stdout).not.toContain("No available AWS cell");
  });

  it("preserves deletion denial without retrying, its body or a next step that assumes its cause", () => {
    const result = runCli("delete", [...target, "-y"], {
      routes: [
        {
          method: "delete",
          url: "https://ccm.api.commerce.adobe.com/api/v1/tenants/:id",
          responses: [
            {
              status: 403,
              text: '{"reason":"deletion-disabled"}',
              headers: { "content-type": "application/json" },
            },
          ],
        },
      ],
    });

    expect(result).toMatchObject({
      code: 1,
      mutations: 1,
      output: {
        error: {
          code: "ccm-forbidden",
          possibleCauses: [expect.any(String)],
          next: [],
          retryable: false,
        },
      },
    });

    expect(result.stdout).not.toContain("deletion-disabled");
  });
});
