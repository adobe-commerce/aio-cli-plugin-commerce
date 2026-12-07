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
 * op-1, read once a second. Each read returns the next `--state`, or fails with a retryable error
 * for `retry`. After the last one it is `done`, fails, or stays `running` with `hang`.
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
      `op-1 is ${state}`,
      { label: "build", status: state === "queued" ? "pending" : "succeeded" },
      {
        label: "deploy",
        status: state === "done" ? "succeeded" : "running",
        depth: 1,
      },
    ],
    resume: ["aio", "op", "get", "op-1", "--follow"],
    timeoutMs,
    intervalMs: 1000,
    read: async () => {
      const state = states.shift();

      if (state === "retry") {
        throw new CommandError({
          code: "busy",
          message: "The service is busy.",
          retryable: true,
        });
      }

      if (state === undefined && flags.end === "fail") {
        throw new CommandError({
          code: "operation-failed",
          message: "op-1 failed.",
        });
      }

      return await Promise.resolve(
        state ?? (flags.end === "hang" ? "running" : "done")
      );
    },
    isDone: (state) => state === "done",
  };

  return followed;
};
