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

import { Writable } from "node:stream";
import { fileURLToPath } from "node:url";

import { createDiagnostics } from "@adobe/aio-cli-lib-commerce";
import { createCommandRunner } from "@adobe/aio-cli-lib-commerce/testing";
import { Config } from "@oclif/core";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { ReadStatus } from "#test/fixtures/commands/read-status";

const runCommand = createCommandRunner({
  root: new URL("../..", import.meta.url),
});

const DIM = "\u001B[2m";
const NORMAL = "\u001B[22m";

const config = await Config.load(
  fileURLToPath(new URL("../..", import.meta.url))
);

/** Diagnostics on a terminal, with what they wrote. */
const logOnTerminal = () => {
  const chunks: string[] = [];

  const stream = Object.assign(
    new Writable({
      decodeStrings: false,
      write(chunk: string | Uint8Array, _encoding, done) {
        chunks.push(chunk.toString());

        done();
      },
    }),
    { isTTY: true }
  );

  return {
    diagnostics: createDiagnostics({ config, stream, verbose: true }),
    written: () => chunks.join(""),
  };
};

describe("diagnostics on a terminal", () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ["Date"] });

    vi.setSystemTime(new Date(2026, 11, 8, 14, 3, 21, 442));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  it("prints the time, the level from warn up, the message and each field as key=value, masked", () => {
    vi.stubEnv("NO_COLOR", "1");

    const { diagnostics, written } = logOnTerminal();

    diagnostics.debug("Got a response", {
      url: "https://service.example.com/status",
      status: 404,
      reason: 'said "no"',
      token: "field-token",
      body: { error: "Not found", items: [1, 2] },
    });

    diagnostics.warn("Retrying later");

    expect(written()).toBe(
      [
        String.raw`14:03:21.442 Got a response url=https://service.example.com/status status=404 reason="said \"no\"" token=[redacted] body={"error":"Not found","items":[1,2]}`,
        "14:03:21.442 WARN Retrying later",
        "",
      ].join("\n")
    );
  });

  it("dims the time and each key, and leaves the value in the normal color", () => {
    const { diagnostics, written } = logOnTerminal();

    diagnostics.debug("Listing the instances", { orgId: "org" });

    expect(written()).toBe(
      `${DIM}14:03:21.442${NORMAL} Listing the instances ${DIM}orgId=${NORMAL}org\n`
    );
  });
});

const server = setupServer(
  http.get("https://service.example.com/status", () =>
    HttpResponse.json({ status: "up" })
  )
);

describe("request diagnostics", () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: "error" });
  });

  afterAll(() => {
    server.close();
  });

  it("logs each request with --verbose, with no token, and nothing without it", async () => {
    const quiet = await runCommand(ReadStatus, ["--token=request-token"]);

    const verbose = await runCommand(ReadStatus, [
      "--token=request-token",
      "--json",
      "--verbose",
    ]);

    const lines: unknown = JSON.parse(
      `[${verbose.stderr.trim().replaceAll("\n", ",")}]`
    );

    expect(quiet).toMatchObject({ exitCode: 0, stderr: "" });

    expect(lines).toContainEqual(
      expect.objectContaining({
        method: "GET",
        url: "https://service.example.com/status",
        status: 200,
      })
    );

    expect(verbose.stderr).not.toContain("request-token");
  });

  it("masks a secret key's value in an error body that isn't JSON", async () => {
    server.use(
      http.get(
        "https://service.example.com/status",
        () => HttpResponse.text("token=body-token", { status: 401 }),
        { once: true }
      )
    );

    const run = await runCommand(ReadStatus, [
      "--token=request-token",
      "--json",
      "--verbose",
    ]);

    expect(run.stderr).not.toContain("body-token");
  });
});
