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

import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { LOGIN_HINT } from "#auth";
import { CallService } from "#test/fixtures/commands/call-service";
import { Crash } from "#test/fixtures/commands/crash";
import { Fail } from "#test/fixtures/commands/fail";
import { Greet } from "#test/fixtures/commands/greet";
import { Interrupt } from "#test/fixtures/commands/interrupt";
import { Stop } from "#test/fixtures/commands/stop";
import { runCommand } from "#test/fixtures/run-command";

describe("the base command", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("prints only the result under --json and hands no result back to the launcher", async () => {
    const run = await runCommand(Greet, ["--name", "ada", "--json"]);

    expect(run).toMatchObject({ exitCode: 0, result: undefined, stderr: "" });

    expect(JSON.parse(run.stdout)).toStrictEqual({
      greeting: "ada",
      timeoutMs: null,
    });
  });

  it("parses --timeout as a duration", async () => {
    const run = await runCommand(Greet, [
      "--name=ada",
      "--follow",
      "--timeout=90s",
      "--json",
    ]);

    expect(JSON.parse(run.stdout)).toMatchObject({ timeoutMs: 90_000 });
  });

  it.each([
    [["--json"]],
    [["--name=ada", "--follow", "--timeout=soon", "--json"]],
    [["--name=ada", "--timeout=90s", "--json"]],
  ])("reports invalid usage %j with exit 2", async (argv) => {
    const run = await runCommand(Greet, argv);

    expect(run.exitCode).toBe(2);

    expect(JSON.parse(run.stdout)).toMatchObject({
      error: { code: "invalid-usage" },
    });
  });

  it("finds a command error among the causes and prints it with its details masked", async () => {
    const run = await runCommand(Fail, ["--json"]);

    expect(run).toMatchObject({
      exitCode: 3,
      launcherPrints: false,
      stderr: "",
    });

    expect(JSON.parse(run.stdout)).toStrictEqual({
      error: {
        code: "thing-missing",
        message: "No thing t-1.",
        hint: "Create it first.",
        details: {
          id: "t-1",
          token: "[redacted]",
          headers: { Authorization: "[redacted]" },
          log: ["sent [redacted]"],
        },
      },
    });
  });

  it("prints a human error, its hint and its details on stderr only", async () => {
    const run = await runCommand(Fail);

    expect(run).toMatchObject({ exitCode: 3, stdout: "" });

    expect(run.stderr).toContain("t-1");

    expect(run.stderr).not.toMatch(/secret-token|header-token|text-token/u);
  });

  it("reports an error nothing maps as unexpected-error, with its message masked", async () => {
    const run = await runCommand(Crash, ["--json"]);

    expect(run.exitCode).toBe(1);

    expect(JSON.parse(run.stdout)).toMatchObject({
      error: { code: "unexpected-error" },
    });

    expect(run.stdout).not.toContain("crash-token");

    // Diagnostics are off, so nothing walks the error.
    expect(run.stderr).not.toContain("request-read");
  });

  it("maps a service error with the plugin's mapper", async () => {
    const run = await runCommand(CallService, ["--json"]);

    expect(run.exitCode).toBe(1);

    expect(JSON.parse(run.stdout)).toMatchObject({
      error: { code: "service-unavailable" },
    });
  });

  it("reports a command error that a service error wraps, not the service error", async () => {
    const run = await runCommand(CallService, ["--logged-out", "--json"]);

    expect(JSON.parse(run.stdout)).toMatchObject({
      error: { code: "not-logged-in", hint: LOGIN_HINT },
    });
  });

  it("keeps a command's own exit code without the launcher printing it", async () => {
    const run = await runCommand(Stop, ["--json"]);

    expect(run).toMatchObject({ exitCode: 4, launcherPrints: false });
  });

  it("stops with 130 and the operation id on stderr, without a JSON document", async () => {
    const run = await runCommand(Interrupt, ["--json"]);

    expect(run).toMatchObject({ exitCode: 130, stdout: "" });

    expect(run.stderr).toContain("op-1");
  });

  it("writes masked diagnostics to stderr only with --verbose or DEBUG", async () => {
    const quiet = await runCommand(Greet, ["--name=ada", "--json"]);

    const verbose = await runCommand(Greet, [
      "--name=ada",
      "--json",
      "--verbose",
    ]);

    vi.stubEnv("DEBUG", "aio-commerce");

    const debug = await runCommand(Greet, ["--name=ada", "--json"]);

    expect(quiet.stderr).toBe("");

    expect(verbose.stderr).toContain("greeting");

    expect(debug.stderr).toContain("greeting");

    expect(`${verbose.stderr}${debug.stderr}`).not.toContain(
      "diagnostic-token"
    );
  });
});
