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
import timers from "node:timers/promises";
import { isDeepStrictEqual } from "node:util";

import { unicode } from "@clack/prompts";
import stringWidth from "fast-string-width";

import { CommandError } from "#errors";
import { cleanText, emphasize, formatCommand, widthOf } from "#output/format";

import type { Diagnostics } from "#diagnostics";
import type { OutputStream } from "#output/print";
import type { Paint } from "#output/style";

/** A step of an operation, drawn with a glyph for its status and indented by its depth. */
export interface FollowStep {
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

/** The progress lines of a state: a sentence that sums it up, then its steps. */
type Description = readonly [summary: string, ...steps: FollowStep[]];

/** How a follow shows its progress. Under `--json` it shows none. */
interface Progress {
  show: (description: Description) => void;
  retry: (retry: Retry) => void;
  /** Says the follow is still going after a quiet while, off a terminal. */
  beat?: () => void;
  /** Stops animating the running steps and draws them still. */
  stop?: () => void;
}

/**
 * How ky retries a failing request of a read, as its `retry` option. ky doubles its wait from 0.3 s
 * up to `backoffLimit`, and waits a service's `Retry-After` up to `maxRetryAfter`.
 */
interface RetryBudget {
  limit: number;
  backoffLimit: number;
  maxRetryAfter: number;
  /** A read is safe to repeat, so a POST that reads, such as a sync, is retried too. */
  methods: string[];
}

/**
 * What a follow passes to each read, in the shape of ky's options: the signal that stops the
 * follow, the retries of a failing request and the hook that shows each retry as progress.
 */
interface ReadOptions {
  signal: AbortSignal;
  retry: RetryBudget;
  hooks: {
    beforeRetry: ((state: { error: Error; retryCount: number }) => void)[];
  };
}

/** An asynchronous operation a command follows until it ends. */
export interface FollowOperation<S> {
  /** The operation's id, named when following stops. */
  id: string;
  /** The state the command already has. */
  initial: S;
  /** What the operation does, such as "creating test-instance", for "Still creating test-instance." */
  activity: string;
  /** The progress lines of a state: a sentence that sums it up, then its steps. Progress cleans each label. */
  describe: (state: S) => Description;
  /** The command that continues following, shown when following stops before the end. */
  resume: readonly string[];
  /** The log of a background process that keeps following, named when following stops. */
  watcherLog?: string;
  /** How long to follow for a command without `--timeout`, such as a hook. */
  timeoutMs?: number;
  /** How long to wait between two reads. */
  intervalMs: number;
  /**
   * Reads the current state. It passes `options` to its ky request, so ky retries a failure that
   * can pass later and the follow shows each retry. An error it throws ends the follow.
   */
  read: (options: ReadOptions) => Promise<S>;
  /**
   * The retries of each read, about 30 s of them by default. A background process passes
   * {@link BACKGROUND_RETRY}.
   */
  retry?: RetryBudget;
  /** Whether the operation ended in this state. It throws the operation's error when it failed. */
  isDone: (state: S) => boolean;
}

/** The command's side of a follow. */
interface FollowContext {
  stderr: OutputStream;
  paint: Paint;
  json: boolean;
  /** Whether to redraw progress in place: stderr is a terminal, outside CI, without diagnostics. */
  live: boolean;
  timeoutMs: number | undefined;
  /** The command's mapper of service errors, which names the failure a retry follows. */
  mapError?: (error: Error) => CommandError | undefined;
  diagnostics: Diagnostics;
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

// clack's spinner frames and delay, which it doesn't export.
const FRAMES = unicode ? ["◒", "◐", "◓", "◑"] : ["•", "o", "O", "0"];
const FRAME_MS = unicode ? 80 : 120;

const HEARTBEAT_MS = 30_000;

/** About 30 s of failing attempts: waits of 0.3, 0.6, 1.2, 2.4 and 4.8 s, then 7 s three times. */
const FOREGROUND_RETRY: RetryBudget = {
  limit: 8,
  backoffLimit: 7000,
  maxRetryAfter: 7000,
  methods: ["get", "post"],
};

/**
 * The retries of a read in a background process that follows an operation: about 5 minutes of
 * failing attempts, with waits that grow from 0.3 s to 30 s.
 */
export const BACKGROUND_RETRY: RetryBudget = {
  limit: 16,
  backoffLimit: 30_000,
  maxRetryAfter: 30_000,
  methods: ["get", "post"],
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
 * Creates the progress of a follow: redrawn in place when it is live, else one line per change
 * with a heartbeat.
 */
const createProgress = (context: FollowContext, activity: string) => {
  const { stderr, paint } = context;
  let printedAt = Date.now();

  const render = (
    [summary, ...steps]: Description,
    running = GLYPHS.running[0]
  ) => [
    cleanText(summary),
    ...steps.map(({ label, status, depth = 0 }) => {
      const [glyph, token] = GLYPHS[status];
      const shown = status === "running" ? running : glyph;

      return `${"  ".repeat(depth)}${paint(token, shown)} ${cleanText(label)}`;
    }),
  ];

  const write = (lines: readonly string[]) => {
    stderr.write(`${lines.join("\n")}\n`);

    printedAt = Date.now();
  };

  if (context.live) {
    const columns = widthOf(stderr);
    let rows = 0;

    const redraw = (lines: string[], footer: string) => {
      moveCursor(stderr, 0, -rows);

      clearScreenDown(stderr);

      // A blank line sets the footer apart from the tree.
      const shown = [...lines, "", paint("muted", footer)];

      // The terminal wraps a line wider than itself, so a line can take several rows.
      rows = shown.reduce(
        (sum, line) =>
          sum + Math.max(1, Math.ceil(stringWidth(line) / columns)),
        0
      );

      write(shown);
    };

    let current: Description | undefined;
    let footer = "";
    let frame = 0;
    let animation: NodeJS.Timeout | undefined;

    const draw = (running?: string) => {
      if (current !== undefined) {
        redraw(render(current, running), footer);
      }
    };

    return {
      show: (description: Description) => {
        current = description;
        footer = `Last checked at ${clock()}.`;

        draw(FRAMES[frame]);

        // Between polls, the running steps turn through the frames.
        animation ??= setInterval(() => {
          frame = (frame + 1) % FRAMES.length;

          draw(FRAMES[frame]);
        }, FRAME_MS);
      },
      retry: (retry: Retry) => {
        footer = describeRetry(retry);

        draw(FRAMES[frame]);
      },
      stop: () => {
        clearInterval(animation);

        draw();
      },
    };
  }

  let drawn: string[] = [];

  return {
    show: (description: Description) => {
      const next = render(description);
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
 * Says that following stopped while the operation, named by `id`, keeps going, and where its
 * watcher logs.
 */
const stoppedFollowing = <S>(
  operation: FollowOperation<S>,
  id: string,
  after = ""
) =>
  [
    `Stopped following ${id}${after}. It keeps going.`,
    ...(operation.watcherLog === undefined
      ? []
      : [
          `A background process keeps following it. Its log is ${operation.watcherLog}.`,
        ]),
  ].join(" ");

/** Says on stderr that following stopped at the timeout, and how to continue. */
const printTimeout = <S>(
  operation: FollowOperation<S>,
  { stderr, paint }: FollowContext,
  timeoutMs = 0
) => {
  stderr.write(
    [
      "",
      paint(
        "warning",
        stoppedFollowing(
          operation,
          paint("emphasis", operation.id),
          ` after ${formatDuration(timeoutMs)}`
        )
      ),
      "Continue with",
      paint("command", formatCommand(operation.resume)),
      "",
    ].join("\n")
  );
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
  const retry = operation.retry ?? FOREGROUND_RETRY;

  const options: ReadOptions = {
    signal: controller.signal,
    retry,
    hooks: {
      beforeRetry: [
        ({ error, retryCount }) => {
          progress?.retry({
            reason: CommandError.from(error, context.mapError).message.replace(
              /\.$/u,
              ""
            ),
            attempt: retryCount,
            limit: retry.limit,
          });
        },
      ],
    },
  };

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

  let described = operation.describe(latest);

  context.diagnostics.debug("Following the operation", {
    id: operation.id,
    state: described,
    timeoutMs,
    intervalMs: operation.intervalMs,
  });

  progress?.show(described);

  try {
    for (;;) {
      // oxlint-disable-next-line no-await-in-loop -- Each read waits for the one before it.
      latest = await operation.read(options);

      const description = operation.describe(latest);

      if (!isDeepStrictEqual(description, described)) {
        context.diagnostics.debug("The operation changed state", {
          id: operation.id,
          state: description,
        });
      }

      described = description;

      progress?.show(description);

      if (operation.isDone(latest)) {
        break;
      }

      // oxlint-disable-next-line no-await-in-loop -- Each read waits for the one before it.
      await timers.setTimeout(operation.intervalMs, undefined, {
        signal: controller.signal,
      });
    }
  } catch (error) {
    // What a read or a wait throws after the abort is how it stopped, not a failure of the operation.
    if (stopped === undefined) {
      throw error;
    }
  } finally {
    progress?.stop?.();

    clearTimeout(timer);

    clearInterval(heartbeat);

    process.removeListener("SIGINT", interrupt);
  }

  context.diagnostics.debug("Stopped following the operation", {
    id: operation.id,
    reason: stopped ?? "ended",
  });

  if (stopped === "interrupt") {
    throw new CommandError({
      exit: "interrupted",
      code: "cancelled",
      message: stoppedFollowing(operation, emphasize(operation.id)),
      next: [{ label: "Continue with", command: operation.resume }],
    });
  }

  if (stopped === "timeout" && !context.json) {
    printTimeout(operation, context, timeoutMs);
  }

  return { state: latest, timedOut: stopped === "timeout" };
};
