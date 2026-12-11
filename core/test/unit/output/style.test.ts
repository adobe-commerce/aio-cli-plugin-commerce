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

import { fileURLToPath } from "node:url";

import { statusCell } from "@adobe/aio-cli-lib-commerce/output";
import { Config } from "@oclif/core";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { createPaint } from "#output/style";

const root = fileURLToPath(new URL("../../..", import.meta.url));

describe(createPaint, () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("takes a role's color from the commerce key of aio's theme", async () => {
    const config = await Config.load(root);

    config.theme = { commerce: { emphasis: "magenta" } };

    expect(createPaint({ isTTY: true }, config)("emphasis", "READY")).toBe(
      "\u001B[35mREADY\u001B[39m"
    );
  });

  it.each([
    ["with NO_COLOR", { NO_COLOR: "1" }, true],
    ["in a pipe", { FORCE_COLOR: undefined }, false],
  ] as const)("leaves a role plain %s", async (_where, variables, isTTY) => {
    for (const [name, value] of Object.entries(variables)) {
      vi.stubEnv(name, value);
    }

    const paint = createPaint({ isTTY }, await Config.load(root));

    expect(paint("info", "READY")).toBe("READY");
  });
});

describe(statusCell, () => {
  it("colors a status by its role, and mutes one without a role", () => {
    expect([
      statusCell("IN_PROGRESS", "progress"),
      statusCell("SOMETHING_NEW", undefined),
    ]).toStrictEqual([
      { text: "IN_PROGRESS", token: "progress" },
      { text: "SOMETHING_NEW", token: "muted" },
    ]);
  });
});
