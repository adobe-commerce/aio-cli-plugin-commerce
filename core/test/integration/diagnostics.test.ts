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

import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

import { ReadStatus } from "#test/fixtures/commands/read-status";
import { runCommand } from "#test/utils/run-command";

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
