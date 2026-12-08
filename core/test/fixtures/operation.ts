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

import type { FollowOperation } from "@adobe/aio-cli-lib-commerce";

/**
 * op-1, read once a second. Each read returns the next `--state`. For `retry`, it reports a retry
 * as ky would and returns the state after it. After the last one it is `done`, fails, or stays
 * `running` with `hang`. Its steps are a root, `pipeline`, and two steps under it, the second with
 * a bell character inside its label, `deploy`. The summary has a bell too, as service text may.
 */
export const operation = (
  flags: { state: string[]; end: string },
  timeoutMs?: number
) => {
  const states = [...flags.state];

  const followed: FollowOperation<string> = {
    id: "op-1",
    initial: "queued",
    activity: "running op-1",
    describe: (state) => [
      `op-1 is\u0007 ${state}`,
      {
        label: "pipeline",
        status: state === "done" ? "succeeded" : "running",
      },
      {
        label: "build",
        status: state === "queued" ? "pending" : "succeeded",
        depth: 1,
      },
      {
        label: "dep\u0007loy",
        status: state === "done" ? "succeeded" : "running",
        depth: 1,
      },
    ],
    resume: ["aio", "op", "get", "op-1", "--follow"],
    timeoutMs,
    intervalMs: 1000,
    read: async ({ hooks }) => {
      let state = states.shift();

      if (state === "retry") {
        for (const hook of hooks.beforeRetry) {
          hook({ error: new Error("The service is busy."), retryCount: 1 });
        }

        state = states.shift();
      }

      if (state === undefined && flags.end === "fail") {
        throw new CommandError({
          code: "operation-failed",
          message: "op-1 failed.",
        });
      }

      return state ?? (flags.end === "hang" ? "running" : "done");
    },
    isDone: (state) => state === "done",
  };

  return followed;
};
