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

const listingWithCredits = {
  method: "get" as const,
  url: "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org",
  responses: [
    {
      status: 200,
      text: JSON.stringify({
        tenants: [tenant],
        credits: [
          {
            product: "COMMERCE_AS_A_CLOUD_SERVICE",
            environment: "SANDBOX",
            used: 2,
            total: 5,
          },
        ],
      }),
    },
  ],
};

describe("create options command", () => {
  it("shows each region, product and environment with its cloud providers, data packs and credits", () => {
    const { code, stdout } = runCli("create options", [], {
      json: false,
      routes: [listingWithCredits],
    });

    expect({ code, stdout }).toStrictEqual({
      code: 0,
      stdout: [
        "NA\tCOMMERCE_AS_A_CLOUD_SERVICE\tSANDBOX\tAWS,AZURE\tADOBE_STORE\t3 of 5 left",
        "NA\tCOMMERCE_AS_A_CLOUD_SERVICE\tPRODUCTION\tAWS\t\t",
        "NA\tCOMMERCE_OPTIMIZER\tSANDBOX\tAWS\t\t",
        "NA\tCOMMERCE_OPTIMIZER\tPRODUCTION\tAWS\t\t",
        "",
      ].join("\n"),
    });
  });

  it("leaves the credits column and field out when Commerce Cloud Manager sends none", () => {
    const { code, stdout } = runCli("create options", [], { json: false });

    expect(runCli("create options", []).output).not.toHaveProperty("credits");

    expect({ code, stdout }).toStrictEqual({
      code: 0,
      stdout: [
        "NA\tCOMMERCE_AS_A_CLOUD_SERVICE\tSANDBOX\tAWS,AZURE\tADOBE_STORE",
        "NA\tCOMMERCE_AS_A_CLOUD_SERVICE\tPRODUCTION\tAWS\t",
        "NA\tCOMMERCE_OPTIMIZER\tSANDBOX\tAWS\t",
        "NA\tCOMMERCE_OPTIMIZER\tPRODUCTION\tAWS\t",
        "",
      ].join("\n"),
    });
  });

  it("returns the credits used and total by product and environment", () => {
    expect(
      runCli("create options", [], { routes: [listingWithCredits] })
    ).toMatchObject({
      code: 0,
      output: {
        credits: [
          {
            product: "COMMERCE_AS_A_CLOUD_SERVICE",
            environment: "SANDBOX",
            used: 2,
            total: 5,
          },
        ],
      },
    });
  });

  it("validates untrusted metadata responses", () => {
    expect(
      runCli("create options", [], {
        routes: [
          {
            method: "get",
            url: "https://ccm.api.commerce.adobe.com/api/v1/metadata",
            responses: [{ status: 200, text: '{"regions":"invalid"}' }],
          },
        ],
      })
    ).toMatchObject({
      code: 1,
      output: {
        error: {
          code: "invalid-ccm-response",
          details: {
            issues: [{ path: "regions" }, { path: "availableDataPacks" }],
          },
        },
      },
    });
  });
});
