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
import ky from "ky";

import type { FollowOperation } from "@adobe/aio-cli-lib-commerce";

/** Where the example service answers with the state of op-1, as plain text. */
export const OPERATION_URL = "https://service.example.com/operations/op-1";

/**
 * op-1, read from the example service once a second until it is `done` or `failed`. Its steps are
 * `build` and `deploy`, the second with a bell character inside its label. The summary has a bell
 * too, as service text may.
 *
 * @param timeoutMs - How long to follow without `--timeout`, as a hook does.
 */
export const operation = (timeoutMs?: number) => {
  const followed: FollowOperation<string> = {
    id: "op-1",
    initial: "queued",
    activity: "running op-1",
    describe: (state) => [
      `op-1 is\u0007 ${state}`,
      {
        label: "build",
        status: state === "queued" ? "pending" : "succeeded",
      },
      {
        label: "dep\u0007loy",
        status: state === "done" ? "succeeded" : "running",
      },
    ],
    resume: ["aio", "op", "get", "op-1", "--follow"],
    timeoutMs,
    intervalMs: 1000,
    read: async (options) => await ky.get(OPERATION_URL, options).text(),
    isDone: (state) => {
      if (state === "failed") {
        throw new CommandError({
          code: "operation-failed",
          message: "op-1 failed.",
        });
      }

      return state === "done";
    },
  };

  return followed;
};
