import config from "@adobe/aio-lib-core-config";
import { describe, expect, it } from "vite-plus/test";

import { runCli } from "../../../fixtures/cli.test-utils.ts";

const target = ["--instance", "https://shop.example.com"];

describe("instance requests", () => {
  it.each([
    { command: "http", args: ["POST", "orders", ...target] },
    { command: "graphql", args: ["mutation { example }", ...target] },
  ])(
    "authenticates $command previews without sending them",
    ({ command, args }) => {
      expect(runCli(command, [...args, "--dry-run"])).toMatchObject({
        code: 0,
        output: {
          dryRun: true,
          target: { instance: { id: null, name: null } },
          changes: [{ action: "request" }],
        },
        requests: "",
        configChanged: false,
        mutations: 0,
      });

      config.delete("ims");

      expect(runCli(command, [...args, "--dry-run"])).toMatchObject({
        code: 1,
        output: { error: { code: "not-logged-in" } },
        requests: "",
      });
    }
  );
});
