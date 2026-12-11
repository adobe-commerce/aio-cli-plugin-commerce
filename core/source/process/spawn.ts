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
import { closeSync, openSync } from "node:fs";
import { Socket } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

import type { Diagnostics } from "#diagnostics";

// The markers have no AIO_ prefix, which aio would read as config.
/** The variable that gives a detached child its owner's process id. */
export const OWNER_PID = "COMMERCE_DETACHED_OWNER_PID";

/** The variable that gives a detached child the descriptor of its owner's pipe. */
export const OWNER_FD = "COMMERCE_DETACHED_OWNER_FD";

/** The descriptor of the pipe, after stdin, stdout and stderr. */
const PIPE_FD = 3;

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
 * @param options - `args` for the script, `logName` that names the log file, `script`, the file
 * Node runs, which defaults to the script of this process, and the command's `diagnostics`.
 *
 * @returns The child's process id and log path, or `undefined` when it couldn't start.
 */
export const spawnDetached = (options: {
  args: string[];
  logName: string;
  script?: string;
  diagnostics?: Diagnostics;
}) => {
  const script = options.script ?? process.argv[1];
  const safeName = options.logName.replaceAll(/[^\w.-]/gu, "_");
  const logPath = path.join(tmpdir(), `${safeName}-${Date.now()}.log`);
  let pid: number | undefined;
  let log: number | undefined;

  options.diagnostics?.debug("Starting a detached process", {
    script,
    args: options.args,
    logPath,
  });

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
