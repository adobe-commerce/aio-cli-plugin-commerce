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
  CommandError,
  createDiagnostics,
  createPaint,
  readToken as readLoginToken,
} from "@adobe/aio-cli-lib-commerce";
import config from "@adobe/aio-lib-core-config";
import { getCliEnv } from "@adobe/aio-lib-env";
import * as v from "valibot";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { Interfaces } from "@oclif/core";

// The name of aio's CLI IMS context, the one `aio login` fills.
const CLI_CONTEXT = "cli";

const orgSchema = v.pipe(v.string(), v.trim(), v.nonEmpty());

/** Read the global IMS organization, never the numeric Console identifier. */
export const getOrgId = () => {
  const parsed = v.safeParse(
    orgSchema,
    config.get("console.org.code", "global")
  );

  if (!parsed.success) {
    throw new CommandError({
      code: "org-required",
      message: "No global Console organization is selected.",
      hint: "Select one first.",
      next: [
        {
          label: "Select an organization",
          command: ["aio", "console", "org", "select"],
        },
      ],
      exit: "usage",
    });
  }

  return parsed.output;
};

const contextEnvSchema = v.object({ env: v.optional(v.string()) });
const contextNameSchema = v.pipe(v.string(), v.nonEmpty());

// The IMS context the token comes from: the current one, else `cli`, as core's token read picks it.
const readContextName = () => {
  const current = v.safeParse(
    contextNameSchema,
    config.get("ims.config.current")
  );

  return current.success ? current.output : CLI_CONTEXT;
};

/** What a session needs from its command. */
interface SessionSource {
  /** Reads the user's access token, as the command's `readToken` does. */
  readToken: () => Promise<string>;
  /** The command's diagnostics, which log the org and the login on the first read. */
  diagnostics: Diagnostics;
}

/**
 * Creates the aio session of one command. Each read checks the org and that the IMS context
 * belongs to aio's CLI environment, then reads a token through the command.
 *
 * @param source - How the command reads the token, and its diagnostics.
 */
export const createSession = ({ readToken, diagnostics }: SessionSource) => {
  let logged = false;

  const getSession = async () => {
    const orgId = getOrgId();
    const env = getCliEnv();
    const imsContext = readContextName();

    const stored = v.safeParse(
      contextEnvSchema,
      config.get(`ims.contexts.${imsContext}`)
    );

    if (!logged) {
      logged = true;

      diagnostics.debug("Read the organization and the login", {
        orgId,
        orgSource: "global",
        env,
        imsContext,
      });
    }

    if (stored.success && (stored.output.env ?? env) !== env) {
      throw new CommandError({
        code: "login-env-mismatch",
        message: "The aio login belongs to a different CLI environment.",
        hint: "Log in again in the selected aio environment.",
        next: [{ label: "Log in", command: ["aio", "login"] }],
      });
    }

    const accessToken = await readToken();

    return {
      orgId,
      env,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "x-api-key":
          env === "prod"
            ? "aio-cli-console-auth"
            : "aio-cli-console-auth-stage",
      },
    };
  };

  return {
    getSession,
    /** The headers of a service request, read again for each request. */
    getHeaders: async () => {
      const { headers } = await getSession();

      return headers;
    },
  };
};

/** The aio session of one command. */
export type Session = ReturnType<typeof createSession>;

/**
 * The aio session and diagnostics of a hook another plugin runs. The session reads aio's login and
 * never starts one. With `DEBUG` set, the diagnostics write on stderr in aio's theme.
 *
 * @param cliConfig - The oclif config the hook runs with.
 */
export const createHookSession = (cliConfig: Interfaces.Config) => {
  const diagnostics = createDiagnostics({
    enabled: (process.env.DEBUG ?? "") !== "",
    stream: process.stderr,
    paint: createPaint(
      process.stderr,
      cliConfig.theme,
      cliConfig.scopedEnvVarTrue?.("DISABLE_THEME") ?? false
    ),
  });

  const session = createSession({
    readToken: async () =>
      await readLoginToken({
        stderr: process.stderr,
        interactive: false,
        diagnostics,
      }),
    diagnostics,
  });

  return { session, diagnostics };
};
