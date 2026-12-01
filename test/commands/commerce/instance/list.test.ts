import { describe, expect, it } from "vite-plus/test";

import { runCli, runScenario } from "../../../fixtures/cli.test-utils.ts";
import type { Scenario } from "../../../fixtures/cli.test-utils.ts";
import { tenant } from "../../../fixtures/commerce-cloud-manager.fixture.ts";

const listing = "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org";

const scenarios: Scenario[] = [
  {
    name: "listing does not require a default",
    steps: [{ command: "list", args: [] }],
    expected: {
      code: 0,
      output: { instances: [{ tenantId: tenant.tenantId }] },
    },
  },
];

describe("list command", () => {
  it("uses public owner-scoped listing and preserves pending tenants without URLs", () => {
    const result = runCli("list", [], {
      routes: [
        {
          method: "get",
          url: listing,
          requestHeaders: {
            authorization: "Bearer test-user-token",
            "x-gw-ims-ownerorg": null,
          },
          responses: [
            {
              status: 200,
              text: JSON.stringify({
                tenants: [{ ...tenant, state: "IN_PROGRESS", serviceURLs: {} }],
              }),
            },
          ],
        },
      ],
    });

    expect(result).toMatchObject({
      code: 0,
      output: {
        instances: [
          { tenantId: tenant.tenantId, state: "IN_PROGRESS", serviceURLs: {} },
        ],
      },
    });

    expect(result.requests).toContain("/tenants/owner/org%40AdobeOrg");
  });
});

describe.each(scenarios)("$name", (scenario) => {
  it("matches the expected CLI behavior", () => {
    expect(runScenario(scenario)).toMatchObject(scenario.expected);
  });
});
