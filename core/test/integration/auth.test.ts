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
import { setupServer } from "msw/node";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { Token } from "#test/fixtures/commands/token";
import { runCommand } from "#test/utils/run-command";

import type { JsonObject } from "type-fest";

const configFile = path.join(
  mkdtempSync(path.join(tmpdir(), "core-auth-test-")),
  "aio"
);

/** Writes aio's config and loads it again. */
const writeConfig = (content: JsonObject) => {
  writeFileSync(configFile, JSON.stringify(content));

  config.reload();

  return readFileSync(configFile, "utf-8");
};

/** Writes aio's config with an organization and a `cli` login whose token expires in `expiresInMs`. */
const writeLogin = (expiresInMs: number) =>
  writeConfig({
    console: { org: { code: "org@AdobeOrg" } },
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
  });

const server = setupServer();

describe("reading aio's login", () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: "error" });
  });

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

  afterAll(() => {
    server.close();
  });

  it("reads the token of aio's login without writing aio's config", async () => {
    const before = writeLogin(3_600_000);

    const run = await runCommand(Token, ["--json"]);

    expect(JSON.parse(run.stdout)).toStrictEqual({
      org: "org@AdobeOrg",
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

  it("refuses a login of another CLI environment before it reads a token", async () => {
    const requests: string[] = [];

    server.events.on("request:start", ({ request }) => {
      requests.push(request.url);
    });

    // An expired access token with a valid refresh token makes aio-lib-ims ask IMS for a new one.
    writeConfig({
      console: { org: { code: "org@AdobeOrg" } },
      ims: {
        contexts: {
          cli: {
            env: "stage",
            access_token: { token: "cached-token", expiry: Date.now() },
            refresh_token: {
              token: "refresh-token",
              expiry: Date.now() + 3_600_000,
            },
          },
        },
      },
    });

    const run = await runCommand(Token, ["--json"]);

    expect(run.exitCode).toBe(1);

    expect(JSON.parse(run.stdout)).toMatchObject({
      error: { code: "login-env-mismatch" },
    });

    expect(requests).toStrictEqual([]);
  });

  it("fails with org-required, exit 2, when aio has no organization selected", async () => {
    writeConfig({ console: { org: { code: " " } } });

    const run = await runCommand(Token, ["--json"]);

    expect(run.exitCode).toBe(2);

    expect(JSON.parse(run.stdout)).toMatchObject({
      error: {
        code: "org-required",
        next: [{ argv: ["aio", "console", "org", "select"] }],
      },
    });
  });
});
