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

import { readFile } from "node:fs/promises";

import {
  createCommandRunner,
  createTempAioConfig,
} from "@adobe/aio-cli-lib-commerce/testing";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vite-plus/test";

import { Token } from "#test/fixtures/commands/token";

const runCommand = createCommandRunner({
  root: new URL("../..", import.meta.url),
});

const server = setupServer();

describe("reading aio's login", () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: "error" });
  });

  beforeEach(() => {
    vi.stubEnv("CI", undefined);

    return () => {
      vi.unstubAllEnvs();
      server.resetHandlers();
    };
  });

  afterAll(() => {
    server.close();
  });

  it("reads the token of aio's login without writing aio's config", async () => {
    const aio = await createTempAioConfig();

    onTestFinished(aio.cleanup);

    const before = await readFile(aio.file, "utf-8");

    const run = await runCommand(Token, ["--json"]);

    expect(run.json).toStrictEqual({
      org: "org@AdobeOrg",
      length: "test-user-token".length,
    });

    await expect(readFile(aio.file, "utf-8")).resolves.toBe(before);
  });

  // aio-lib-ims renews nothing with 10 minutes or less left, so 5 minutes needs a new login.
  it.each([
    ["without a terminal", [], false],
    ["with login turned off", ["--no-login"], true],
  ])(
    "asks for aio login %s, without starting it",
    async (_case, argv: string[], terminal) => {
      const aio = await createTempAioConfig({
        login: { expiresInMs: 300_000 },
      });

      onTestFinished(aio.cleanup);

      const before = await readFile(aio.file, "utf-8");

      const run = await runCommand(Token, [...argv, "--json"], { terminal });

      expect(run.exitCode).toBe(1);

      expect(run.json).toMatchObject({
        error: { code: "not-logged-in", next: [{ argv: ["aio", "login"] }] },
      });

      // The browser login needs `cli.bare-output` in the cli context, written only to start it.
      await expect(readFile(aio.file, "utf-8")).resolves.toBe(before);
    }
  );

  it("asks for aio login without a terminal when IMS refuses to renew it, without starting it", async () => {
    server.use(
      http.post("https://ims-na1.adobelogin.com/ims/token/v1", () =>
        HttpResponse.json({ error: "invalid_grant" }, { status: 400 })
      )
    );

    const payload = Buffer.from(
      JSON.stringify({ type: "refresh_token" })
    ).toString("base64url");

    // An earlier login on a terminal, or `aio app deploy`, leaves `cli.bare-output` in the context,
    // which lets aio-lib-ims fall back to its browser login. `open` and `timeout` keep that login
    // from opening a browser or waiting if it starts.
    const aio = await createTempAioConfig({
      login: false,
      config: {
        ims: {
          contexts: {
            cli: {
              "cli.bare-output": true,
              open: false,
              timeout: 1,
              access_token: { token: "cached-token", expiry: Date.now() },
              refresh_token: {
                token: `e30.${payload}.signature`,
                expiry: Date.now() + 3_600_000,
              },
            },
          },
        },
      },
    });

    onTestFinished(aio.cleanup);

    // A started login prints its URI on the process's stderr, which fails the run.
    const run = await runCommand(Token, ["--json"]);

    expect(run.exitCode).toBe(1);

    expect(run.json).toMatchObject({
      error: { code: "not-logged-in", next: [{ argv: ["aio", "login"] }] },
    });
  });

  it("offers no aio login in CI", async () => {
    vi.stubEnv("CI", "true");

    const aio = await createTempAioConfig({ login: { expiresInMs: 300_000 } });

    onTestFinished(aio.cleanup);

    const run = await runCommand(Token, ["--json"]);

    expect(run.json).toMatchObject({
      error: { code: "not-logged-in", next: [] },
    });
  });

  it("refuses a login of another CLI environment before it reads a token", async () => {
    const requests: string[] = [];

    server.events.on("request:start", ({ request }) => {
      requests.push(request.url);
    });

    // An expired access token with a valid refresh token makes aio-lib-ims ask IMS for a new one.
    const aio = await createTempAioConfig({
      login: false,
      config: {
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
      },
    });

    onTestFinished(aio.cleanup);

    const run = await runCommand(Token, ["--json"]);

    expect(run.exitCode).toBe(1);

    expect(run.json).toMatchObject({
      error: { code: "login-env-mismatch" },
    });

    expect(requests).toStrictEqual([]);
  });

  // Selecting an organization needs a login, so a missing login is reported first.
  it.each([
    ["with a login", {}, 2, "org-required"],
    ["without a login", false, 1, "not-logged-in"],
  ] as const)(
    "fails when aio has no organization selected, %s",
    async (_case, login, exitCode, code) => {
      const aio = await createTempAioConfig({ login, org: { code: " " } });

      onTestFinished(aio.cleanup);

      const run = await runCommand(Token, ["--json"]);

      expect(run.exitCode).toBe(exitCode);
      expect(run.json).toMatchObject({ error: { code } });
    }
  );
});
