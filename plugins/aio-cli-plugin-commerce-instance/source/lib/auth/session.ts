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
  loginHeaders,
  readToken as readLoginToken,
  readSelectedOrg,
} from "@adobe/aio-cli-lib-commerce";
import config from "@adobe/aio-lib-core-config";
import * as v from "valibot";

import type { Interfaces } from "@oclif/core";

// The organization `aio console org select` saves, with the name it saves next to the id.
const selectedOrgSchema = v.object({
  code: v.string(),
  name: v.pipe(v.string(), v.trim(), v.nonEmpty()),
});

/**
 * How a message names an organization: its name with its id, such as "Acme Inc (1234@AdobeOrg)",
 * when it is the one aio has selected and aio saved its name, else its id alone.
 *
 * @param orgId - The organization's IMS id.
 */
export const nameOrg = (orgId: string) => {
  const selected = v.safeParse(
    selectedOrgSchema,
    config.get("console.org", "global")
  );

  return selected.success && selected.output.code === orgId
    ? `${selected.output.name} (${orgId})`
    : orgId;
};

/**
 * Creates the aio session of one command: the headers of a Commerce Cloud Manager request, with a
 * token read through the command.
 *
 * @param readToken - Reads the user's access token, as the command's `readToken` does.
 */
export const createSession = (readToken: () => Promise<string>) => ({
  /** The headers of a service request, read again for each request. */
  getHeaders: async () => loginHeaders(await readToken()),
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
