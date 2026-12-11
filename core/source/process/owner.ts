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

import { once } from "node:events";
import { Socket } from "node:net";
import { setInterval as every } from "node:timers/promises";

import { OWNER_FD, OWNER_PID } from "#process/spawn";

/** How often a child checks that its owner's process still runs, in milliseconds. */
const PID_CHECK_INTERVAL = 1000;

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
