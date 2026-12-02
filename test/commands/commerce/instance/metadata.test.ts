import { describe, expect, it } from "vite-plus/test";

import { runCli } from "../../../fixtures/cli.test-utils.ts";

describe("metadata command", () => {
  it("validates untrusted metadata responses", () => {
    expect(
      runCli("metadata", [], {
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
