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

import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import config from "@adobe/aio-lib-core-config";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { Token } from "#test/fixtures/commands/token";
import { runCommand } from "#test/fixtures/run-command";

const configFile = path.join(
  mkdtempSync(path.join(tmpdir(), "core-auth-test-")),
  "aio"
);

/** Writes aio's config with a `cli` login whose token expires in `expiresInMs`. */
const writeLogin = (expiresInMs: number) => {
  writeFileSync(
    configFile,
    JSON.stringify({
      ims: {
        contexts: {
          cli: {
            access_token: {
              token: "cached-token",
              expiry: Date.now() + expiresInMs,
            },
          },
        },
      },
    })
  );

  config.reload();

  return readFileSync(configFile, "utf-8");
};

describe("reading the token", () => {
  beforeEach(() => {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith("AIO_")) {
        vi.stubEnv(key, undefined);
      }
    }

    vi.stubEnv("AIO_CONFIG_FILE", configFile);

    vi.stubEnv("CI", undefined);

    return () => {
      vi.unstubAllEnvs();
    };
  });

  it("reads the token of aio's login without writing aio's config", async () => {
    const before = writeLogin(3_600_000);

    const run = await runCommand(Token, ["--json"]);

    expect(JSON.parse(run.stdout)).toStrictEqual({
      length: "cached-token".length,
    });

    expect(readFileSync(configFile, "utf-8")).toBe(before);
  });

  // aio-lib-ims renews nothing with 10 minutes or less left, so 5 minutes needs a new login.
  it.each([
    ["without a terminal", [], false],
    ["with login turned off", ["--no-login"], true],
  ])(
    "asks for aio login %s, without starting it",
    async (_case, argv: string[], terminal) => {
      const before = writeLogin(300_000);

      const run = await runCommand(Token, [...argv, "--json"], { terminal });

      expect(run.exitCode).toBe(1);

      expect(JSON.parse(run.stdout)).toMatchObject({
        error: { code: "not-logged-in", next: [{ argv: ["aio", "login"] }] },
      });

      // The browser login needs `cli.bare-output` in the cli context, written only to start it.
      expect(readFileSync(configFile, "utf-8")).toBe(before);
    }
  );

  it("offers no aio login in CI", async () => {
    vi.stubEnv("CI", "true");

    writeLogin(300_000);

    const run = await runCommand(Token, ["--json"]);

    expect(JSON.parse(run.stdout)).toMatchObject({
      error: { code: "not-logged-in", next: [] },
    });
  });
});
