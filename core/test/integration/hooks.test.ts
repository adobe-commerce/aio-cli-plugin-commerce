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

import { createCommandRunner } from "@adobe/aio-cli-lib-commerce/testing";
import { describe, expect, it } from "vite-plus/test";

import { Ask } from "#test/fixtures/commands/ask";
import { Target } from "#test/fixtures/commands/target";

const root = new URL("../..", import.meta.url);

const runCommand = createCommandRunner({
  root,
  hooks: { "test:ask": "./test/fixtures/hooks/answer.ts" },
});

describe("a hook another plugin answers", () => {
  it("returns the plugin's answer", async () => {
    const run = await runCommand(Ask, ["why", "--json"]);

    expect(run.exitCode).toBe(0);
    expect(run.json).toStrictEqual({ answer: "why" });
  });

  it("fails with the error the hook threw, though it is another copy of core's CommandError", async () => {
    const run = await runCommand(Ask, ["secret", "--json"]);

    expect(run.exitCode).toBe(1);
    expect(run.json).toMatchObject({ error: { code: "question-refused" } });
  });

  it("fails with invalid-hook-answer when the answer doesn't parse", async () => {
    const run = await runCommand(Ask, ["riddle", "--json"]);

    expect(run.exitCode).toBe(1);
    expect(run.json).toMatchObject({ error: { code: "invalid-hook-answer" } });
  });

  it("fails with plugin-missing and the install command when no plugin answers", async () => {
    const run = await createCommandRunner({ root })(Ask, ["why", "--json"]);

    expect(run.exitCode).toBe(1);

    expect(run.json).toMatchObject({
      error: {
        code: "plugin-missing",
        next: [
          {
            argv: [
              "aio",
              "plugins",
              "install",
              "@adobe/aio-cli-plugin-answers",
            ],
          },
        ],
      },
    });
  });
});

describe("requireInstance", () => {
  const runTarget = createCommandRunner({
    root,
    hooks: { "commerce:instance:resolve": "./test/fixtures/hooks/resolve.ts" },
  });

  it("fails with missing-input, exit 2, when the instance plugin resolves no instance, with the command to rerun with one and the plugin's own steps after it", async () => {
    const run = await runTarget(Target, ["--json"]);

    expect(run).toMatchObject({
      exitCode: 2,
      json: {
        error: {
          code: "missing-input",
          details: { missing: ["instance"] },
          next: [
            { argv: ["aio", "target", "--instance", "<instance>"] },
            { argv: ["aio", "commerce", "instance", "list"] },
            { argv: ["aio", "pick"] },
          ],
        },
      },
    });
  });
});
