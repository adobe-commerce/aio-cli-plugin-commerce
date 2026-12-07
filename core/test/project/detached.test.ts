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

import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { rm, watch } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { waitForOwnerExit } from "@adobe/aio-cli-lib-commerce/project";
import * as v from "valibot";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { modeOf } from "#test/project/project.test-utils";

const fixture = (name: string) =>
  fileURLToPath(new URL(`../fixtures/project/${name}`, import.meta.url));

/** Runs Node and returns its stdout once it exits. */
const runNode = async (args: string[], env: NodeJS.ProcessEnv) => {
  const child = spawn(process.execPath, args, {
    env,
    stdio: ["ignore", "pipe", "inherit"],
  });

  let stdout = "";

  child.stdout.setEncoding("utf-8").on("data", (chunk: string) => {
    stdout += chunk;
  });

  await once(child, "close");

  return { pid: child.pid, stdout };
};

/** The first line of a file another process writes, once it is complete. */
const firstLine = async (file: string) => {
  const complete = () => readFileSync(file, "utf-8").includes("\n");

  if (!complete()) {
    for await (const _change of watch(file)) {
      if (complete()) {
        break;
      }
    }
  }

  return readFileSync(file, "utf-8").split("\n")[0];
};

describe("spawnDetached", () => {
  let logPath: string;
  let childLine: string | undefined;

  beforeAll(async () => {
    const owner = await runNode([fixture("detached-owner.fixture.ts")], {
      ...process.env,
      FORCE_COLOR: "1",
      DEBUG: "*",
      AIO_LOG_LEVEL: "debug",
    });

    ({ logPath } = v.parse(
      v.pipe(v.string(), v.parseJson(), v.object({ logPath: v.string() })),
      owner.stdout
    ));

    childLine = await firstLine(logPath);
  });

  afterAll(async () => {
    await rm(logPath, { force: true });
  });

  it("starts a child that outlives its owner, learns of its exit through the pipe, and gets no colors or log variables", () => {
    expect(JSON.parse(childLine ?? "")).toStrictEqual({
      reason: "pipe",
      CI: "true",
    });
  });

  it("writes the log in the temp folder, readable only by the user", async () => {
    expect(logPath).toMatch(/aio_commerce_detached_test-\d+\.log$/u);

    await expect(modeOf(logPath)).resolves.toBe("600");
  });
});

describe(waitForOwnerExit, () => {
  let stoppedOwner: string;

  beforeAll(async () => {
    const owner = await runNode(["--version"], {});

    const child = await runNode([fixture("detached-child.fixture.ts")], {
      PATH: process.env.PATH,
      COMMERCE_DETACHED_OWNER_PID: String(owner.pid),
      // No pipe is open at this descriptor, so only the process check can end the wait.
      COMMERCE_DETACHED_OWNER_FD: "99",
    });

    stoppedOwner = child.stdout;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("falls back to the owner's process id when there is no pipe", () => {
    expect(JSON.parse(stoppedOwner)).toMatchObject({ reason: "pid" });
  });

  it("resolves at once in a process spawnDetached didn't start", async () => {
    vi.stubEnv("COMMERCE_DETACHED_OWNER_PID", undefined);

    vi.stubEnv("COMMERCE_DETACHED_OWNER_FD", undefined);

    await expect(waitForOwnerExit()).resolves.toBe("not-detached");
  });
});
