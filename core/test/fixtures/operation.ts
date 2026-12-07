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

import { CommandError } from "@adobe/aio-cli-lib-commerce";

/** Waits on the global timers, which a test can fake. */
const sleep = async (ms: number, signal: AbortSignal) => {
  // oxlint-disable-next-line promise/avoid-new -- node:timers/promises can't be faked.
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);

    signal.addEventListener("abort", () => {
      clearTimeout(timer);

      reject(new Error("Aborted."));
    });
  });
};

/** op-1, which reaches each `--state` a second apart, then ends, fails or never ends. */
export const operation = (
  flags: { state: string[]; end: string },
  timeoutMs?: number
) => ({
  id: "op-1",
  initial: "queued",
  activity: "running op-1",
  describe: (state: string) => [
    `op-1 is ${state}`,
    {
      label: "build",
      status:
        state === "queued" ? ("pending" as const) : ("succeeded" as const),
    },
    {
      label: "deploy",
      status: state === "done" ? ("succeeded" as const) : ("running" as const),
      depth: 1,
    },
  ],
  resume: ["aio", "op", "get", "op-1", "--follow"],
  timeoutMs,
  async *poll({
    signal,
    retrying,
  }: {
    signal: AbortSignal;
    retrying: (retry: {
      reason: string;
      attempt: number;
      limit: number;
    }) => void;
  }) {
    for (const state of flags.state) {
      // oxlint-disable-next-line no-await-in-loop -- Each poll waits for the one before it.
      await sleep(1000, signal);

      if (state === "retry") {
        retrying({
          reason: "The service did not answer",
          attempt: 1,
          limit: 3,
        });
      } else {
        yield state;
      }
    }

    if (flags.end === "fail") {
      throw new CommandError({
        code: "operation-failed",
        message: "op-1 failed.",
      });
    }

    if (flags.end === "hang") {
      await sleep(86_400_000, signal);
    }
  },
});
