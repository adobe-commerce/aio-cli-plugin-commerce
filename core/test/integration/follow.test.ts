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

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { Hook } from "#test/fixtures/commands/hook";
import { Watch } from "#test/fixtures/commands/watch";
import { runCommand } from "#test/utils/run-command";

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

describe("following an operation", () => {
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
  });

  it("returns the last state under --json and prints no progress", async () => {
    const run = await settle(
      runCommand(Watch, [
        "--follow",
        "--state=running",
        "--state=done",
        "--json",
      ])
    );

    expect(run).toMatchObject({ exitCode: 0, stderr: "" });

    expect(JSON.parse(run.stdout)).toStrictEqual({
      state: "done",
      timedOut: false,
    });
  });

  it("prints each new state and each retry off a terminal", async () => {
    const run = await settle(
      runCommand(Watch, [
        "--follow",
        "--state=running",
        "--state=retry",
        "--state=done",
      ])
    );

    expect(run.stderr).toContain("op-1 is queued");

    expect(run.stderr).toContain("op-1 is running");

    expect(run.stderr).toContain("The service is busy");

    expect(run.stderr).toContain("(1 of 8)");

    expect(run.stderr).toContain("op-1 is done");
  });

  it("draws the steps under the root with their labels cleaned", async () => {
    const run = await settle(
      runCommand(Watch, ["--follow", "--state=running", "--state=done"])
    );

    expect(run.stderr).toContain("deploy");

    expect(run.stderr).not.toContain("pipeline");
  });

  it("says it is still following after 30 quiet seconds off a terminal", async () => {
    const early = await settle(
      runCommand(Watch, ["--follow", "--timeout=20s", "--end=hang"])
    );

    const late = await settle(
      runCommand(Watch, ["--follow", "--timeout=1m", "--end=hang"])
    );

    expect(early.stderr).not.toContain("running op-1");

    expect(late.stderr).toContain("running op-1");
  });

  it("stops at --timeout with exit 4 and the command that continues", async () => {
    const human = await settle(
      runCommand(Watch, ["--follow", "--timeout=1m", "--end=hang"])
    );

    const json = await settle(
      runCommand(Watch, ["--follow", "--timeout=1m", "--end=hang", "--json"])
    );

    expect(human.exitCode).toBe(4);

    expect(human.stderr).toContain(RESUME);

    expect(json).toMatchObject({ exitCode: 4, stderr: "" });

    expect(JSON.parse(json.stdout)).toStrictEqual({
      state: "running",
      timedOut: true,
    });
  });

  it("stops at five minutes without --timeout", async () => {
    let seconds = 0;

    const run = await settle(
      runCommand(Watch, ["--follow", "--end=hang", "--json"]),
      (second) => {
        seconds = second;
      }
    );

    expect(run.exitCode).toBe(4);

    expect(seconds).toBe(300);
  });

  it("stops at the operation's own timeout in a command without follow flags", async () => {
    let seconds = 0;

    const run = await settle(
      runCommand(Hook, ["--end=hang", "--json"]),
      (second) => {
        seconds = second;
      }
    );

    expect(run.exitCode).toBe(4);

    expect(seconds).toBe(120);
  });

  it("exits 0 at its own timeout when a background process keeps following", async () => {
    const run = await settle(
      runCommand(Hook, ["--end=hang", "--watcher", "--json"])
    );

    expect(run.exitCode).toBe(0);

    expect(JSON.parse(run.stdout)).toMatchObject({ timedOut: true });
  });

  it("reports a failed operation as the command's error", async () => {
    const run = await settle(
      runCommand(Watch, ["--follow", "--state=running", "--end=fail", "--json"])
    );

    expect(run.exitCode).toBe(1);

    expect(JSON.parse(run.stdout)).toMatchObject({
      error: { code: "operation-failed" },
    });
  });

  it("stops on Ctrl-C with exit 130 and the command that continues", async () => {
    const run = await settle(
      runCommand(Watch, ["--follow", "--end=hang"]),
      (second) => {
        if (second === 3) {
          process.emit("SIGINT");
        }
      }
    );

    expect(run).toMatchObject({ exitCode: 130, stdout: "" });

    expect(run.stderr).toContain(RESUME);
  });
});
