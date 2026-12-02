import { describe, expect, it } from "vite-plus/test";

import { runCli } from "../../fixtures/cli.test-utils.ts";

const target = ["--instance", "https://shop.example.com"];

describe("instance previews", () => {
  it("names the exact global config file in a local context preview", () => {
    expect(runCli("use", [...target, "--dry-run"])).toMatchObject({
      code: 0,
      output: {
        target: { file: process.env.AIO_CONFIG_FILE },
        changes: [{ action: "select", resource: "commerce.instance" }],
      },
      configChanged: false,
    });
  });
});
