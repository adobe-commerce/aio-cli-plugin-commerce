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

import timers from "node:timers/promises";
import { format } from "node:util";

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import config from "@adobe/aio-lib-core-config";
import { getCliEnv as readCliEnv } from "@adobe/aio-lib-env";
import ims from "@adobe/aio-lib-ims";
import * as v from "valibot";

import { CommandError } from "#errors";

import type { Diagnostics } from "#diagnostics";
import type { OutputStream } from "#output/print";

// The name of aio's CLI IMS context, the one `aio login` fills.
const CLI_CONTEXT = "cli";

// The setting of an IMS context that lets aio-lib-ims fall back to aio's browser login.
const BARE_OUTPUT = "cli.bare-output";

// aio-lib-ims merges getToken's options over the context's data, and the browser login checks the
// setting again in that merge, so this makes a failed renewal fail even when the context has it.
const WITHOUT_LOGIN = { [BARE_OUTPUT]: undefined };

// The code of the error `@adobe/aio-lib-ims-oauth` throws when a login would open a browser in CI.
const CI_LOGIN_ERROR = "IMSOAUTHCLI_LOGIN_CI_ERROR";

// aio-lib-ims uses a token only while it has more than 10 minutes left.
const MIN_TOKEN_LIFE_MS = 600_000;

/**
 * aio's CLI environment, as `@adobe/aio-lib-env` reads it: `AIO_CLI_ENV`, else `cli.env`, else
 * `prod`.
 */
export const getCliEnv: () => "prod" | "stage" = readCliEnv;

// The API key of aio's own login, which Adobe's services check against its token.
const AIO_API_KEYS = {
  prod: "aio-cli-console-auth",
  stage: "aio-cli-console-auth-stage",
} as const;

/**
 * The headers that send aio's login with a request: the token as a bearer token, and the API key
 * of aio's login in aio's CLI environment. A command reads them with its `readLoginHeaders`.
 *
 * @param token - The token, as `readToken` reads it.
 */
export const loginHeaders = (token: string) => ({
  Authorization: `Bearer ${token}`,
  "x-api-key": AIO_API_KEYS[getCliEnv()],
});

/** The Experience Cloud host of aio's CLI environment, where Commerce's pages in it open. */
export const getExperienceCloudHost = () =>
  getCliEnv() === "stage"
    ? "experience-stage.adobe.com"
    : "experience.adobe.com";

const orgSchema = v.pipe(v.string(), v.trim(), v.nonEmpty());

const tokenSchema = v.object({
  token: v.string(),
  expiry: v.union([v.number(), v.string()]),
});

const contextSchema = v.object({
  data: v.optional(
    v.object({
      env: v.optional(v.string()),
      access_token: v.optional(tokenSchema),
      refresh_token: v.optional(tokenSchema),
    })
  ),
});

const errorCodeSchema = v.object({ code: v.literal(CI_LOGIN_ERROR) });

// Whether aio-lib-ims can give a token for the context without a new login.
const hasUsableToken = (data: v.InferOutput<typeof contextSchema>["data"]) =>
  [data?.access_token, data?.refresh_token].some(
    (token) =>
      token !== undefined &&
      Number(token.expiry) > Date.now() + MIN_TOKEN_LIFE_MS
  );

// aio's browser login prints its progress with `console.log`, which would land in stdout and break `--json`.
const withConsoleLogOn = async <T>(
  stream: OutputStream,
  read: () => Promise<T>
) => {
  const { log } = console;

  console.log = (...items) => {
    stream.write(`${format(...items)}\n`);
  };

  try {
    return await read();
  } finally {
    console.log = log;
  }
};

const withTimeout = async <T>(read: Promise<T>, timeoutMs: number) => {
  const controller = new AbortController();

  const timeout = timers
    .setTimeout(timeoutMs, undefined, { signal: controller.signal })
    .then(() => {
      throw new Error(`No token after ${timeoutMs / 1000} seconds.`);
    });

  try {
    return await Promise.race([read, timeout]);
  } finally {
    // The race handles the rejection this causes.
    controller.abort();
  }
};

const notLoggedIn = (message: string, cause?: unknown) => {
  const ci = (process.env.CI ?? "") !== "";

  return new CommandError(
    {
      code: "not-logged-in",
      message,
      hint: ci
        ? "Put a server-to-server token in aio's cli context before this step, for example with the oauth_sts step of adobe/aio-apps-action."
        : undefined,
      next: ci
        ? []
        : [
            {
              label: "Log in, then run the command again",
              command: ["aio", "login"],
            },
          ],
    },
    { cause }
  );
};

/**
 * Reads the IMS organization selected in aio's global config, which `aio console org select` sets.
 * It is the organization's IMS id, never its numeric Console id.
 *
 * @returns The organization, or `undefined` when none is selected.
 */
export const findSelectedOrg = () => {
  const parsed = v.safeParse(
    orgSchema,
    config.get("console.org.code", "global")
  );

  return parsed.success ? parsed.output : undefined;
};

/**
 * Reads the IMS organization selected in aio, as {@link findSelectedOrg} does. Selecting one needs
 * aio's login, so when none is selected it reads the token first, and a missing login fails or
 * starts as that read decides. A command calls its own `readSelectedOrg`; this one is for code
 * that runs without a command, such as an oclif hook.
 *
 * @param readUserToken - Reads the user's token, such as {@link readToken} with the caller's options.
 *
 * @throws {CommandError} What `readUserToken` throws, such as `not-logged-in`, when none is selected.
 * @throws {CommandError} `org-required`, exit 2, when none is selected after the token read.
 */
export const readSelectedOrg = async (readUserToken: () => Promise<string>) => {
  const org = findSelectedOrg();

  if (org === undefined) {
    await readUserToken();

    throw new CommandError({
      code: "org-required",
      exit: "usage",
      message: "aio has no organization selected.",
      next: [
        {
          label: "Select an organization",
          command: ["aio", "console", "org", "select"],
        },
      ],
    });
  }

  return org;
};

/** What {@link readToken} needs from the caller. */
interface TokenRead {
  /** Where aio's browser login prints, such as the command's stderr. */
  stderr: OutputStream;
  /** Whether a prompt can run, which a browser login needs too. */
  interactive: boolean;
  /** `false` fails with `not-logged-in` instead of starting aio's browser login. */
  login?: boolean;
  /** How long the read may take, for a process that can't answer a login. */
  timeoutMs?: number;
  /** Where the read says which IMS context it reads and that it opens aio's browser login. */
  diagnostics?: Diagnostics;
}

/**
 * Reads the user's access token from aio's login: the current IMS context, else `cli`, renewed by
 * aio-lib-ims when it expires. With no usable login, a terminal gets aio's browser login, as
 * `aio app deploy` does, unless `login` is `false`. A command calls its own `readToken`; this one
 * is for code that runs without a command, such as an oclif hook.
 *
 * @param read - Where the login prints, whether a prompt can run, and the caller's options.
 *
 * @throws {CommandError} `login-env-mismatch` when the IMS context was logged in to another CLI
 * environment than aio's CLI environment.
 * @throws {CommandError} `not-logged-in` when no token can be read without a login that can't run.
 */
export const readToken = async ({
  stderr,
  interactive,
  login = true,
  timeoutMs,
  diagnostics,
}: TokenRead) => {
  const current = await ims.context.getCurrent();

  const contextName =
    current === undefined || current === "" ? CLI_CONTEXT : current;

  const context = v.safeParse(
    contextSchema,
    await ims.context.get(contextName)
  );

  const data = context.success ? context.output.data : undefined;
  const env = getCliEnv();

  diagnostics?.debug("Reading the token", { imsContext: contextName, env });

  if (data?.env !== undefined && data.env !== env) {
    throw new CommandError({
      code: "login-env-mismatch",
      message: "The aio login belongs to a different CLI environment.",
      hint: "Log in again in the selected aio environment.",
      next: [{ label: "Log in", command: ["aio", "login"] }],
    });
  }

  const canLogIn = login && interactive;

  if (contextName === CLI_CONTEXT && !hasUsableToken(data)) {
    if (!canLogIn) {
      throw notLoggedIn("aio is not logged in.");
    }

    diagnostics?.debug("Opening aio's browser login");

    // aio's browser login runs only for a context with this setting, which `aio app deploy` sets too.
    await ims.context.setCli?.({ [BARE_OUTPUT]: true }, false);
  }

  // When IMS refuses to renew the token, aio-lib-ims falls back to the browser login.
  const token = withConsoleLogOn(
    stderr,
    async () => await ims.getToken(contextName, canLogIn ? {} : WITHOUT_LOGIN)
  );

  try {
    return timeoutMs === undefined
      ? await token
      : await withTimeout(token, timeoutMs);
  } catch (error) {
    if (!canLogIn) {
      throw notLoggedIn(
        "aio could not get an access token without a new login.",
        error
      );
    }

    const reason = v.is(errorCodeSchema, error)
      ? "aio can't open a browser to log in in CI."
      : stringifyError(error);

    throw notLoggedIn(`aio could not get an access token. ${reason}`, error);
  }
};
