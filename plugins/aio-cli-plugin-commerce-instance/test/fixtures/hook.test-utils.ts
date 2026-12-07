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

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const fixture = fileURLToPath(new URL("hook.fixture.ts", import.meta.url));

/**
 * Runs `commerce:instance:resolve` as oclif runs it, in a fresh process with the test's aio config.
 *
 * @param root - The folder whose `.aio` the hook reads.
 * @param selector - The instance the user gave, if any.
 * @param variables - More environment variables for the process.
 *
 * @returns What each plugin's hook returned, and the code and exit of each error it threw.
 */
export const runResolveHook = (
  root: string,
  selector?: string,
  variables: Record<string, string> = {}
) => {
  const result = spawnSync(
    process.execPath,
    [fixture, root, ...(selector === undefined ? [] : [selector])],
    {
      env: {
        ...process.env,
        // oclif looks up a hook's TypeScript source through the tsconfig unless NODE_ENV is
        // production, and the fixture names the source itself.
        NODE_ENV: "production",
        NODE_NO_WARNINGS: "1",
        ...variables,
      },
      encoding: "utf-8",
      timeout: 15_000,
    }
  );

  const output: unknown = JSON.parse(result.stdout);

  return output;
};
