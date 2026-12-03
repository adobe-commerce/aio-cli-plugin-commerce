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
import { PassThrough } from "node:stream";

import config from "@adobe/aio-lib-core-config";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { createTokenReader, withConsoleLogOn } from "#auth";
import { silentLog } from "#output/log";
import { collect } from "#test/fixtures/run-command";

const configFile = path.join(
  mkdtempSync(path.join(tmpdir(), "common-auth-test-")),
  "aio"
);

/** A command's prompt state: a terminal or not, with stderr collected. */
const promptContext = (terminal: boolean) => {
  const stderr = collect();

  return {
    stderr,
    context: {
      json: false,
      output: {
        stdin: Object.assign(new PassThrough(), { isTTY: terminal }),
        stdout: collect(terminal).stream,
        stderr: stderr.stream,
        log: silentLog,
        stderrLog: silentLog,
      },
    },
  };
};

const writeCliContext = (expiresInMs: number) => {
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
};

describe("token reader", () => {
  beforeEach(() => {
    for (const key of Object.keys(process.env)) {
      if (key.startsWith("AIO_")) {
        vi.stubEnv(key, undefined);
      }
    }

    vi.stubEnv("AIO_CONFIG_FILE", configFile);

    vi.stubEnv("CI", "");

    return () => {
      vi.unstubAllEnvs();
    };
  });

  it("reads a cached token without writing aio's config", async () => {
    writeCliContext(3_600_000);

    const before = readFileSync(configFile, "utf-8");

    await expect(
      createTokenReader(promptContext(false).context)()
    ).resolves.toBe("cached-token");

    expect(readFileSync(configFile, "utf-8")).toBe(before);
  });

  it.each([
    ["without a terminal", false, false],
    ["under --json", true, true],
  ])(
    "fails %s instead of starting aio's browser login",
    async (_case, terminal, json) => {
      // aio-lib-ims renews nothing with 10 minutes or less left.
      writeCliContext(300_000);

      const before = readFileSync(configFile, "utf-8");
      const { context } = promptContext(terminal);

      await expect(
        createTokenReader({ ...context, json })()
      ).rejects.toMatchObject({ code: "not-logged-in", exitCode: 1 });

      // The browser login needs `cli.bare-output` in the cli context, written only to start it.
      expect(readFileSync(configFile, "utf-8")).toBe(before);
    }
  );
});

describe("console output during a token read", () => {
  it("goes to the given stream, and console.log is restored after", async () => {
    const { stderr } = promptContext(false);
    const { log } = console;

    await withConsoleLogOn(stderr.stream, async () => {
      console.log("Waiting for browser login...");

      await Promise.resolve();
    });

    expect(stderr.read()).toBe("Waiting for browser login...\n");

    expect(console.log).toBe(log);
  });
});
