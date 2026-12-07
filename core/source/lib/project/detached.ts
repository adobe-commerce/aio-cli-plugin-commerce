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
import { closeSync, openSync } from "node:fs";
import { Socket } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { setInterval as every } from "node:timers/promises";

// The markers have no AIO_ prefix, which aio would read as config.
/** The variable that gives a detached child its owner's process id. */
const OWNER_PID = "COMMERCE_DETACHED_OWNER_PID";

/** The variable that gives a detached child the descriptor of its owner's pipe. */
const OWNER_FD = "COMMERCE_DETACHED_OWNER_FD";

/** The descriptor of the pipe, after stdin, stdout and stderr. */
const PIPE_FD = 3;

/** How often a child checks that its owner's process still runs, in milliseconds. */
const PID_CHECK_INTERVAL = 1000;

/**
 * Starts `script` detached, with its output in the file `log`.
 *
 * @throws {Error} When the process can't be spawned.
 */
const start = (script: string, args: string[], log: number) => {
  const {
    AIO_LOG_LEVEL: _level,
    DEBUG: _debug,
    FORCE_COLOR: _color,
    ...environment
  } = process.env;

  const child = spawn(process.execPath, [script, ...args], {
    detached: true,
    env: {
      ...environment,
      CI: "true",
      [OWNER_PID]: String(process.pid),
      [OWNER_FD]: String(PIPE_FD),
    },
    stdio: ["ignore", log, log, "pipe"],
  });

  child.on("error", () => {
    // A failed start shows as the missing pid, not as an unhandled event.
  });

  // The pipe closes when this process exits, which tells the child its owner is gone.
  const pipe = child.stdio[PIPE_FD];

  if (pipe instanceof Socket) {
    pipe.unref();
  }

  child.unref();

  return child.pid;
};

/**
 * Starts a command of this CLI in a detached process that outlives this one, such as a watcher
 * that keeps running after the command returns. The child gets `CI=true`, and loses
 * `FORCE_COLOR`, `DEBUG` and `AIO_LOG_LEVEL`, so its log holds no colors or tokens. Its stdout and
 * stderr go to a log file in the temp folder that only the user can read. It never throws.
 *
 * @param options - `args` for the script, `logName` that names the log file, and `script`, the
 * file Node runs, which defaults to the script of this process.
 *
 * @returns The child's process id and log path, or `undefined` when it couldn't start.
 */
export const spawnDetached = (options: {
  args: string[];
  logName: string;
  script?: string;
}) => {
  const script = options.script ?? process.argv[1];
  const safeName = options.logName.replaceAll(/[^\w.-]/gu, "_");
  const logPath = path.join(tmpdir(), `${safeName}-${Date.now()}.log`);
  let pid: number | undefined;
  let log: number | undefined;

  try {
    log = openSync(logPath, "a", 0o600);

    pid = script === undefined ? undefined : start(script, options.args, log);
  } catch {
    // The caller learns that the child didn't start from the missing pid.
  } finally {
    if (log !== undefined) {
      closeSync(log);
    }
  }

  return pid === undefined ? undefined : { pid, logPath };
};

/** Reads a variable that holds a non-negative integer. */
const readMarker = (name: string) => {
  const value = Number(process.env[name]);

  return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
};

/** Whether the process still runs. A process of another user counts. */
const isRunning = (pid: number) => {
  try {
    process.kill(pid, 0);

    return true;
  } catch (error) {
    return !(
      error instanceof Error &&
      "code" in error &&
      error.code === "ESRCH"
    );
  }
};

/** Resolves when the owner's pipe closes, which an error does too. */
const pipeClosed = async (pipe: Socket) => {
  try {
    await once(pipe, "close");
  } catch {
    // An error on the pipe means its other end is gone.
  }

  return "pipe" as const;
};

/** Resolves when the process is gone, checked every second until `signal` aborts. */
const processGone = async (pid: number, signal: AbortSignal) => {
  for await (const owner of every(PID_CHECK_INTERVAL, pid, { signal })) {
    if (!isRunning(owner)) {
      break;
    }
  }

  return "pid" as const;
};

/**
 * Waits until the process that started this one with `spawnDetached` exits.
 *
 * @returns `pipe` when the owner's pipe closes, `pid` when its process is gone first, or
 * `not-detached` at once when `spawnDetached` didn't start this process.
 */
export const waitForOwnerExit = async () => {
  const pid = readMarker(OWNER_PID);
  const fd = readMarker(OWNER_FD);

  if (pid === undefined || fd === undefined) {
    return "not-detached";
  }

  const stop = new AbortController();
  const waits: Promise<"pipe" | "pid">[] = [processGone(pid, stop.signal)];
  let pipe: Socket | undefined;

  try {
    pipe = new Socket({ fd, readable: true, writable: false });

    pipe.resume();

    waits.push(pipeClosed(pipe));
  } catch {
    // Without the pipe, the process check alone tells when the owner exits.
  }

  try {
    return await Promise.race(waits);
  } finally {
    stop.abort();

    pipe?.destroy();
  }
};
