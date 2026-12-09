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

import { setImmediate } from "node:timers/promises";
import { stripVTControlCharacters } from "node:util";

import { createCommandRunner } from "@adobe/aio-cli-lib-commerce/testing";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { Hook } from "#test/fixtures/commands/hook";
import { Watch } from "#test/fixtures/commands/watch";
import { OPERATION_URL } from "#test/fixtures/operation";

const runCommand = createCommandRunner({
  root: new URL("../..", import.meta.url),
});

/**
 * Moves the fake clock a second at a time while the run waits on a timer, until it ends, and runs
 * `at` on each second. While no timer is pending, such as while oclif loads, it lets real time pass.
 */
const settle = async <T>(
  pending: Promise<T>,
  at: (second: number) => void = () => {}
) => {
  const run = { done: false, second: 0 };

  void pending.finally(() => {
    run.done = true;
  });

  const step: () => Promise<void> = async () => {
    if (run.done) {
      return;
    }

    if (vi.getTimerCount() === 0) {
      await setImmediate();
    } else {
      run.second += 1;

      at(run.second);

      await vi.advanceTimersByTimeAsync(1000);
    }

    await step();
  };

  await step();

  return await pending;
};

const RESUME = "aio op get op-1 --follow";

// What a redraw writes before it draws the state again.
const CLEAR_SCREEN_DOWN = "\u001B[0J";

const server = setupServer();

/** Answers each read of op-1 with the next of `states`, then with `last` from then on. */
const answer = (states: readonly string[], last = "done") => {
  const queue = [...states];

  server.use(
    http.get(OPERATION_URL, () => HttpResponse.text(queue.shift() ?? last))
  );
};

/** Answers every read of op-1 with a 503, and counts the reads. */
const answerBusy = () => {
  const reads = { count: 0 };

  server.use(
    http.get(OPERATION_URL, () => {
      reads.count += 1;

      return new HttpResponse(null, { status: 503 });
    })
  );

  return reads;
};

describe("following an operation", () => {
  beforeAll(() => {
    server.listen({ onUnhandledRequest: "error" });
  });

  beforeEach(() => {
    vi.useFakeTimers({
      fakeNodeBuiltins: true,
      toFake: [
        "setTimeout",
        "clearTimeout",
        "setInterval",
        "clearInterval",
        "Date",
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();

    vi.unstubAllEnvs();

    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  it("returns the last state under --json and prints no progress", async () => {
    answer(["running"]);

    const run = await settle(runCommand(Watch, ["--follow", "--json"]));

    expect(run).toMatchObject({ exitCode: 0, stderr: "" });

    expect(run.json).toStrictEqual({
      state: "done",
      timedOut: false,
    });
  });

  it("prints each new state and each retry off a terminal", async () => {
    answer(["running"]);

    server.use(
      http.get(OPERATION_URL, () => new HttpResponse(null, { status: 503 }), {
        once: true,
      })
    );

    const run = await settle(runCommand(Watch, ["--follow"]));

    expect(run.stderr).toContain("op-1 is queued");

    expect(run.stderr).toContain("(1 of 8)");

    expect(run.stderr).toContain("op-1 is running");

    expect(run.stderr).toContain("op-1 is done");
  });

  it("turns a running step's glyph between polls on a terminal, and draws the last state without a frame, its footer after a blank line", async () => {
    vi.stubEnv("CI", "");

    answer(["running"]);

    const run = await settle(
      runCommand(Watch, ["--follow"], { terminal: true })
    );

    const running = new Set(
      run.stderr.match(/^\S(?= deploy$)/gmu)?.filter((glyph) => glyph !== "✔")
    );

    const last = stripVTControlCharacters(
      run.rawStderr.split(CLEAR_SCREEN_DOWN).at(-1) ?? ""
    );

    expect(running.size).toBeGreaterThan(1);

    expect(last).toMatch(
      /^op-1 is done\n✔ build\n✔ deploy\n\nLast checked at \d{2}:\d{2}:\d{2}\.\n$/u
    );
  });

  it("stops following after the failed reads in a row that ky retries", async () => {
    const reads = answerBusy();

    const run = await settle(runCommand(Watch, ["--follow", "--json"]));

    expect(run.exitCode).toBe(1);

    expect(run.json).toMatchObject({
      error: { code: "service-unavailable", retryable: true },
    });

    expect(reads.count).toBe(9);
  });

  it("draws every step with its label cleaned", async () => {
    answer(["running"]);

    const run = await settle(runCommand(Watch, ["--follow"]));

    expect(run.stderr).toContain("build");

    expect(run.stderr).toContain("deploy");
  });

  it("says it is still following after 30 quiet seconds off a terminal", async () => {
    answer([], "running");

    const early = await settle(
      runCommand(Watch, ["--follow", "--timeout=20s"])
    );

    const late = await settle(runCommand(Watch, ["--follow", "--timeout=1m"]));

    expect(early.stderr).not.toContain("running op-1");

    expect(late.stderr).toContain("running op-1");
  });

  it("stops at --timeout with exit 4 and the command that continues", async () => {
    answer([], "running");

    const human = await settle(runCommand(Watch, ["--follow", "--timeout=1m"]));

    const json = await settle(
      runCommand(Watch, ["--follow", "--timeout=1m", "--json"])
    );

    expect(human.exitCode).toBe(4);

    expect(human.stderr).toContain(RESUME);

    expect(json).toMatchObject({ exitCode: 4, stderr: "" });

    expect(json.json).toStrictEqual({
      state: "running",
      timedOut: true,
    });
  });

  it("stops at five minutes without --timeout", async () => {
    answer([], "running");

    let seconds = 0;

    const run = await settle(
      runCommand(Watch, ["--follow", "--json"]),
      (second) => {
        seconds = second;
      }
    );

    expect(run.exitCode).toBe(4);

    expect(seconds).toBe(300);
  });

  it("stops at the operation's own timeout in a command without follow flags", async () => {
    answer([], "running");

    let seconds = 0;

    const run = await settle(runCommand(Hook, ["--json"]), (second) => {
      seconds = second;
    });

    expect(run.exitCode).toBe(4);

    expect(seconds).toBe(120);
  });

  it("exits 0 at its own timeout when a background process keeps following", async () => {
    answer([], "running");

    const run = await settle(runCommand(Hook, ["--watcher", "--json"]));

    expect(run.exitCode).toBe(0);

    expect(run.json).toMatchObject({ timedOut: true });
  });

  it("reports a failed operation as the command's error", async () => {
    answer(["running"], "failed");

    const run = await settle(runCommand(Watch, ["--follow", "--json"]));

    expect(run.exitCode).toBe(1);

    expect(run.json).toMatchObject({
      error: { code: "operation-failed" },
    });
  });

  it("stops on Ctrl-C with exit 130 and the command that continues", async () => {
    answer([], "running");

    const run = await settle(runCommand(Watch, ["--follow"]), (second) => {
      if (second === 3) {
        process.emit("SIGINT");
      }
    });

    expect(run).toMatchObject({ exitCode: 130, stdout: "" });

    expect(run.stderr).toContain(RESUME);
  });
});
