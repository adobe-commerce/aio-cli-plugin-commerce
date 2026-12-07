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

import { clearScreenDown, moveCursor } from "node:readline";

import * as v from "valibot";

import { CommandError } from "#lib/errors";
import type { OutputStream } from "#lib/output";
import { formatCommand, widthOf } from "#lib/style";
import type { Paint } from "#lib/style";

/** A step of an operation, drawn with a glyph for its status and indented by its depth. */
interface FollowStep {
  label: string;
  status: "pending" | "running" | "succeeded" | "failed" | "skipped";
  depth?: number;
}

/** A retry of a failed read, which progress reports as "Retrying automatically (n of m)". */
interface Retry {
  /** What failed, as a sentence without its period. */
  reason: string;
  attempt: number;
  limit: number;
}

/** How a follow shows its progress. Under `--json` it shows none. */
interface Progress {
  show: (lines: readonly (string | FollowStep)[]) => void;
  retry: (retry: Retry) => void;
  /** Says the follow is still going after a quiet while, off a terminal. */
  beat?: () => void;
}

/** An asynchronous operation a command follows until it ends. */
export interface FollowOperation<S> {
  /** The operation's id, named when following stops. */
  id: string;
  /** The state the command already has. */
  initial: S;
  /** What the operation does, such as "creating test-instance", for "Still creating test-instance." */
  activity: string;
  /** The progress lines of a state: the first sums it up, the rest are its steps. */
  describe: (state: S) => readonly (string | FollowStep)[];
  /** The command that continues following, shown when following stops before the end. */
  resume: readonly string[];
  /** The log of a background process that keeps following, named when following stops. */
  watcherLog?: string;
  /** How long to follow for a command without `--timeout`, such as a hook. */
  timeoutMs?: number;
  /** How long to wait between two reads. */
  intervalMs: number;
  /**
   * Reads the current state. Core retries an error the command reports as `retryable`, up to three
   * times in a row, after its `retryAfterMs` or a growing delay. Any other error ends the follow.
   */
  read: (signal: AbortSignal) => Promise<S>;
  /** Whether the operation ended in this state. It throws the operation's error when it failed. */
  isDone: (state: S) => boolean;
}

/** The command's side of a follow. */
interface FollowContext {
  stderr: OutputStream;
  paint: Paint;
  json: boolean;
  /** Whether someone watches stderr: a terminal, outside CI. */
  live: boolean;
  timeoutMs: number | undefined;
  /** The error the command would report for what a read threw, if one applies. */
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- It takes whatever a read threw.
  classify: (error: unknown) => CommandError | undefined;
}

const GLYPHS: Record<
  FollowStep["status"],
  readonly [string, Parameters<Paint>[0]]
> = {
  pending: ["○", "muted"],
  running: ["◒", "command"],
  succeeded: ["✔", "success"],
  failed: ["✖", "error"],
  skipped: ["–", "muted"],
};

const HEARTBEAT_MS = 30_000;
const RETRY_LIMIT = 3;
const MAX_RETRY_DELAY_MS = 30_000;

/** Waits on the global timers, which tests fake, until `ms` pass or `signal` aborts. */
const sleep = async (ms: number, signal: AbortSignal) => {
  // oxlint-disable-next-line promise/avoid-new -- node:timers/promises ignores the faked global timers.
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);

    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);

        reject(new Error("The follow stopped."));
      },
      { once: true }
    );
  });
};

const clock = () => new Date().toTimeString().slice(0, 8);

const formatDuration = (ms: number) => {
  if (ms % 3_600_000 === 0) {
    return `${ms / 3_600_000}h`;
  }

  return ms % 60_000 === 0 ? `${ms / 60_000}m` : `${Math.round(ms / 1000)}s`;
};

const describeRetry = ({ reason, attempt, limit }: Retry) =>
  `${reason}. Retrying automatically (${attempt} of ${limit}).`;

/**
 * Creates the progress of a follow: redrawn in place when someone watches stderr, else one line
 * per change with a heartbeat.
 */
const createProgress = (context: FollowContext, activity: string) => {
  const { stderr, paint } = context;
  let drawn: string[] = [];
  let printedAt = Date.now();

  const render = (line: string | FollowStep) => {
    if (v.is(v.string(), line)) {
      return line;
    }

    const [glyph, token] = GLYPHS[line.status];

    return `${"  ".repeat(line.depth ?? 0)}${paint(token, glyph)} ${line.label}`;
  };

  const write = (lines: readonly string[]) => {
    stderr.write(`${lines.join("\n")}\n`);

    printedAt = Date.now();
  };

  if (context.live) {
    const width = widthOf(stderr) - 1;

    const redraw = (lines: string[], footer: string) => {
      moveCursor(stderr, 0, -drawn.length);

      clearScreenDown(stderr);

      drawn = [...lines, paint("muted", footer)].map((line) =>
        line.slice(0, width)
      );

      write(drawn);
    };

    let current: string[] = [];

    return {
      show: (lines: readonly (string | FollowStep)[]) => {
        current = lines.map(render);

        redraw(current, `Last checked at ${clock()}.`);
      },
      retry: (retry: Retry) => {
        redraw(current, describeRetry(retry));
      },
    };
  }

  return {
    show: (lines: readonly (string | FollowStep)[]) => {
      const next = lines.map(render);
      const fresh = next.filter((line) => !drawn.includes(line));

      drawn = next;

      if (fresh.length > 0) {
        write(fresh);
      }
    },
    retry: (retry: Retry) => {
      write([describeRetry(retry)]);
    },
    beat: () => {
      if (Date.now() - printedAt >= HEARTBEAT_MS) {
        write([`Still ${activity}. Last checked at ${clock()}.`]);
      }
    },
  };
};

/**
 * Follows an operation to its end, as section 4 of the conventions says. When the timeout passes
 * it stops polling, says how to continue on stderr and returns the latest state with `timedOut`.
 *
 * @param operation - The operation and how to read and describe it.
 * @param context - The command's stderr, `--json` state, timeout and error mapper.
 *
 * @throws {CommandError} On Ctrl-C, exit 130 with the command that continues following.
 */
export const followOperation = async <S>(
  operation: FollowOperation<S>,
  context: FollowContext
) => {
  const controller = new AbortController();

  const progress: Progress | undefined = context.json
    ? undefined
    : createProgress(context, operation.activity);

  const timeoutMs = context.timeoutMs ?? operation.timeoutMs;
  let latest = operation.initial;
  let stopped: "timeout" | "interrupt" | undefined;

  const stop = (reason: "timeout" | "interrupt") => {
    stopped ??= reason;

    controller.abort();
  };

  const interrupt = () => {
    stop("interrupt");
  };

  const timer =
    timeoutMs === undefined
      ? undefined
      : setTimeout(() => {
          stop("timeout");
        }, timeoutMs);

  const heartbeat = setInterval(() => {
    progress?.beat?.();
  }, HEARTBEAT_MS);

  process.once("SIGINT", interrupt);

  progress?.show(operation.describe(latest));

  const stoppedAfter = (time: string) =>
    [
      `Stopped following ${operation.id}${time}. It keeps going.`,
      ...(operation.watcherLog === undefined
        ? []
        : [
            `A background process keeps following it. Its log is ${operation.watcherLog}.`,
          ]),
    ].join(" ");

  const read: (attempt: number) => Promise<S> = async (attempt) => {
    try {
      return await operation.read(controller.signal);
    } catch (error) {
      const reported = context.classify(error);

      if (
        controller.signal.aborted ||
        reported?.retryable !== true ||
        attempt >= RETRY_LIMIT
      ) {
        throw error;
      }

      progress?.retry({
        reason: reported.message.replace(/\.$/u, ""),
        attempt: attempt + 1,
        limit: RETRY_LIMIT,
      });

      await sleep(
        Math.min(
          reported.retryAfterMs ?? 1000 * 2 ** attempt,
          MAX_RETRY_DELAY_MS
        ),
        controller.signal
      );

      return await read(attempt + 1);
    }
  };

  try {
    for (;;) {
      // oxlint-disable-next-line no-await-in-loop -- Each read waits for the one before it.
      latest = await read(0);

      progress?.show(operation.describe(latest));

      if (operation.isDone(latest)) {
        break;
      }

      // oxlint-disable-next-line no-await-in-loop -- Each read waits for the one before it.
      await sleep(operation.intervalMs, controller.signal);
    }
  } catch (error) {
    // What a read or a wait throws after the abort is how it stopped, not a failure of the operation.
    if (stopped === undefined) {
      throw error;
    }
  } finally {
    clearTimeout(timer);

    clearInterval(heartbeat);

    process.removeListener("SIGINT", interrupt);
  }

  if (stopped === "interrupt") {
    throw new CommandError({
      exit: "interrupted",
      code: "cancelled",
      message: stoppedAfter(""),
      next: [{ label: "Continue with", command: operation.resume }],
    });
  }

  if (stopped === "timeout" && !context.json) {
    const { stderr, paint } = context;

    stderr.write(
      [
        paint(
          "warning",
          stoppedAfter(` after ${formatDuration(timeoutMs ?? 0)}`)
        ),
        "Continue with",
        paint("command", formatCommand(operation.resume)),
        "",
      ].join("\n")
    );
  }

  return { state: latest, timedOut: stopped === "timeout" };
};
