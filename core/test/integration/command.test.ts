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
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { CallService } from "#test/fixtures/commands/call-service";
import { Crash } from "#test/fixtures/commands/crash";
import { Echo } from "#test/fixtures/commands/echo";
import { Fail } from "#test/fixtures/commands/fail";
import { Greet } from "#test/fixtures/commands/greet";
import { Request } from "#test/fixtures/commands/request";
import { Stop } from "#test/fixtures/commands/stop";

const runCommand = createCommandRunner({
  root: new URL("../..", import.meta.url),
});

describe("the base command", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("keeps every positional word of a command with strict = false", async () => {
    const run = await runCommand(Echo, ["key", "a", "b", "--json"]);

    expect(run.json).toStrictEqual({ key: "key", values: ["a", "b"] });
  });

  it("leaves no marks of emphasize in a --json document, and the command's data as it is", async () => {
    const run = await runCommand(Echo, ["v-1", "**raw**", "--json"]);

    expect(run.stdout).toBe('{"key":"v-1","values":["**raw**"]}\n');
  });

  it("prints only the result under --json, on one line off a terminal, and hands nothing to the launcher", async () => {
    const run = await runCommand(Greet, ["--name", "ada", "--json"]);

    expect(run).toMatchObject({ exitCode: 0, result: undefined, stderr: "" });

    expect(run.stdout).toBe('{"greeting":"ada","timeoutMs":null}\n');
  });

  it("indents the JSON document on a terminal", async () => {
    const run = await runCommand(Greet, ["--name", "ada", "--json"], {
      stdoutTerminal: true,
    });

    expect(run.json).toStrictEqual({
      greeting: "ada",
      timeoutMs: null,
    });

    expect(run.stdout.split("\n").length).toBeGreaterThan(2);
  });

  it("parses --timeout as a duration", async () => {
    const run = await runCommand(Greet, [
      "--name=ada",
      "--follow",
      "--timeout=90s",
      "--json",
    ]);

    expect(run.json).toMatchObject({ timeoutMs: 90_000 });
  });

  it.each([
    [[], 15_000],
    [["--timeout=2m"], 120_000],
  ])(
    "parses a request's --timeout %j as a duration without --follow",
    async (argv, timeoutMs) => {
      const run = await runCommand(Request, [...argv, "--json"]);

      expect(run.json).toStrictEqual({ timeoutMs });
    }
  );

  it.each([
    [["--json"]],
    [["--name=ada", "--follow", "--timeout=soon", "--json"]],
    [["--name=ada", "--follow", "--timeout=0s", "--json"]],
    [["--name=ada", "--timeout=90s", "--json"]],
    [["--name=ada", "--nope", "--json"]],
  ])(
    "reports invalid usage %j with exit 2 and the help command",
    async (argv) => {
      const run = await runCommand(Greet, argv);

      expect(run.exitCode).toBe(2);

      expect(run.json).toMatchObject({
        error: {
          code: "invalid-usage",
          next: [{ argv: ["aio", "greet", "--help"] }],
        },
      });
    }
  );

  it("reports the command error among the causes with its next commands, and masks its details", async () => {
    const run = await runCommand(Fail, ["--json"]);

    expect(run).toMatchObject({
      exitCode: 3,
      launcherPrints: false,
      stderr: "",
    });

    expect(run.json).toStrictEqual({
      error: {
        code: "thing-missing",
        message: "No thing t-1.",
        possibleCauses: ["Was it deleted?"],
        hint: "Create it first.",
        next: [
          {
            command: "aio thing create 't 1'",
            argv: ["aio", "thing", "create", "t 1"],
          },
        ],
        retryable: false,
        details: {
          id: "detail-only-value",
          token: "[redacted]",
          headers: { Authorization: "[redacted]" },
          log: ["sent [redacted]"],
        },
      },
    });
  });

  it("prints a human error on stderr with its rows and next command, never its details", async () => {
    const run = await runCommand(Fail);

    expect(run).toMatchObject({ exitCode: 3, stdout: "" });

    expect(run.stderr).toContain("t-1");

    expect(run.stderr).toContain("aio thing create 't 1'");

    expect(run.stderr).not.toMatch(
      /detail-only-value|secret-token|header-token|text-token/u
    );
  });

  it("reports an error nothing maps as a bug, without its message, and without walking it", async () => {
    const json = await runCommand(Crash, ["--json"]);

    const human = await runCommand(Crash);

    expect(json.exitCode).toBe(1);

    expect(json.json).toMatchObject({
      error: { code: "unexpected-error", details: { node: process.version } },
    });

    expect(`${json.stdout}${human.stderr}`).not.toMatch(
      /crash-token|request-read/u
    );
  });

  it("maps a service error with the command's mapper, with its retry fields and service", async () => {
    const run = await runCommand(CallService, ["--json"]);

    expect(run.exitCode).toBe(1);

    expect(run.json).toMatchObject({
      error: {
        code: "service-unavailable",
        retryable: true,
        retryAfterMs: 2000,
        details: { service: { name: "Example service", code: "BUSY" } },
      },
    });
  });

  it("reports a command error that a service error wraps, not the service error", async () => {
    const run = await runCommand(CallService, ["--logged-out", "--json"]);

    expect(run.json).toMatchObject({
      error: { code: "not-logged-in" },
    });
  });

  it("keeps a command's own exit code without the launcher printing it", async () => {
    const run = await runCommand(Stop, ["--json"]);

    expect(run).toMatchObject({ exitCode: 4, launcherPrints: false });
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
