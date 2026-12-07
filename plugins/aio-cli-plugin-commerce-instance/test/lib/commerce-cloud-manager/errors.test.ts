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

const listing = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";

const target = ["--instance", tenant.serviceURLs.rest];

describe("Commerce Cloud Manager errors", () => {
  it.each([
    { status: 401, code: "ccm-401", exit: 1 },
    { status: 403, code: "ccm-403", exit: 1 },
    { status: 404, code: "ccm-404", exit: 3 },
    { status: 409, code: "ccm-409", exit: 1 },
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

  it("preserves deletion denial without retrying", () => {
    expect(
      runCli("delete", [...target, "-y"], {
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
      })
    ).toMatchObject({
      code: 1,
      mutations: 1,
      output: {
        error: {
          code: "ccm-403",
          retryable: false,
          details: {
            service: { name: "Commerce Cloud Manager", code: "403" },
            body: { reason: "deletion-disabled" },
          },
        },
      },
    });
  });
});
