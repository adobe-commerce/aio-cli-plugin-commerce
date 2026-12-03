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
