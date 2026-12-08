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

import {
  createDiagnostics,
  getCliEnv,
  readToken as readLoginToken,
  readSelectedOrg,
} from "@adobe/aio-cli-lib-commerce";

import type { Interfaces } from "@oclif/core";

/**
 * Creates the aio session of one command: the headers of a Commerce Cloud Manager request, with a
 * token read through the command.
 *
 * @param readToken - Reads the user's access token, as the command's `readToken` does.
 */
export const createSession = (readToken: () => Promise<string>) => ({
  /** The headers of a service request, read again for each request. */
  getHeaders: async () => ({
    Authorization: `Bearer ${await readToken()}`,
    "x-api-key":
      getCliEnv() === "prod"
        ? "aio-cli-console-auth"
        : "aio-cli-console-auth-stage",
  }),
});

/** The aio session of one command. */
export type Session = ReturnType<typeof createSession>;

/**
 * The aio session, org read and diagnostics of a hook another plugin runs. Both read aio's login
 * and never start one. With `DEBUG` set, the diagnostics write on stderr in aio's theme.
 *
 * @param cliConfig - The oclif config the hook runs with.
 */
export const createHookSession = (cliConfig: Interfaces.Config) => {
  const diagnostics = createDiagnostics({
    config: cliConfig,
    stream: process.stderr,
  });

  const readToken = async () =>
    await readLoginToken({
      stderr: process.stderr,
      interactive: false,
      diagnostics,
    });

  return {
    session: createSession(readToken),
    readOrg: async () => await readSelectedOrg(readToken),
    diagnostics,
  };
};
