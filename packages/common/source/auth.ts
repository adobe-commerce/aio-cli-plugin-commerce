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
import ims from "@adobe/aio-lib-ims";
import * as v from "valibot";

import { CommandError } from "#errors";
import type { OutputStream } from "#output/streams";
import { canPrompt } from "#prompts";
import type { PromptContext } from "#prompts";

/** The name of aio's CLI IMS context, the one `aio login` fills. */
const CLI_CONTEXT = "cli";

/** The code of the error `@adobe/aio-lib-ims-oauth` throws when a login would open a browser in CI. */
const CI_LOGIN_ERROR = "IMSOAUTHCLI_LOGIN_CI_ERROR";

// aio-lib-ims uses a token only while it has more than 10 minutes left.
const MIN_TOKEN_LIFE_MS = 600_000;

/** The hint of an error that a new aio login fixes. */
export const LOGIN_HINT = "Run `aio login`, then try again.";

const CI_LOGIN_HINT =
  "Put a server-to-server token in aio's cli context before this step, for example with the oauth_sts step of adobe/aio-apps-action.";

const tokenSchema = v.object({
  token: v.string(),
  expiry: v.union([v.number(), v.string()]),
});

const contextSchema = v.object({
  data: v.optional(
    v.object({
      access_token: v.optional(tokenSchema),
      refresh_token: v.optional(tokenSchema),
    })
  ),
});

const isCi = () => (process.env.CI ?? "") !== "";

/** The IMS context a token comes from, as `aio app deploy` picks it: the current one, else `cli`. */
export const readContextName = async () => {
  // Parsed like the token below: a plugin that compiles this file without its declaration of
  // aio-lib-ims gets error types from aio-lib-ims's own declarations, but a type from the schema.
  const current = v.parse(
    v.optional(v.string()),
    await ims.context.getCurrent()
  );

  return current === undefined || current === "" ? CLI_CONTEXT : current;
};

/** Whether aio-lib-ims can give a token for the context without a new login. */
const hasUsableToken = async (contextName: string) => {
  const parsed = v.safeParse(contextSchema, await ims.context.get(contextName));

  const data = parsed.success ? parsed.output.data : undefined;

  return [data?.access_token, data?.refresh_token].some(
    (token) =>
      token !== undefined &&
      Number(token.expiry) > Date.now() + MIN_TOKEN_LIFE_MS
  );
};

/**
 * Runs `read` with `console.log` writing to `stream`. aio's browser login prints its progress with
 * `console.log`, which would land in stdout and break `--json`.
 *
 * @param stream - Where `console.log` writes meanwhile, the command's stderr.
 * @param read - What runs meanwhile.
 */
export const withConsoleLogOn = async <T>(
  stream: OutputStream,
  read: () => Promise<T>
) => {
  const { log } = console;

  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- console.log's signature.
  console.log = (...items: unknown[]) => {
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

const notLoggedIn = (message: string, cause?: unknown) =>
  new CommandError(
    {
      code: "not-logged-in",
      message,
      hint: isCi() ? CI_LOGIN_HINT : LOGIN_HINT,
    },
    { cause }
  );

/**
 * Creates the function that reads the user's access token from aio's login. aio-lib-ims renews an
 * expiring token. With no usable login, a terminal gets aio's browser login, as `aio app deploy`
 * does; anywhere a prompt can't run, such as `--json` or CI, the read fails instead.
 *
 * @param context - The output and `--json` state that decide whether a browser login may start.
 * @param options - `timeoutMs`, how long a read may take, for a process that can't answer a login.
 *
 * @throws {CommandError} `not-logged-in` when no token can be read.
 */
export const createTokenReader =
  (context: PromptContext, options: { timeoutMs?: number } = {}) =>
  async () => {
    const contextName = await readContextName();

    if (contextName === CLI_CONTEXT && !(await hasUsableToken(contextName))) {
      if (!canPrompt(context)) {
        throw notLoggedIn("aio is not logged in.");
      }

      // aio's browser login runs only for a context with this setting, which `aio app deploy` sets too.
      await ims.context.setCli?.({ "cli.bare-output": true }, false);
    }

    const read = withConsoleLogOn(context.output.stderr, async () =>
      v.parse(v.string(), await ims.getToken(contextName, {}))
    );

    try {
      return options.timeoutMs === undefined
        ? await read
        : await withTimeout(read, options.timeoutMs);
    } catch (error) {
      const reason =
        error instanceof Error &&
        "code" in error &&
        error.code === CI_LOGIN_ERROR
          ? "aio can't open a browser to log in in CI."
          : stringifyError(error);

      throw notLoggedIn(`aio could not get an access token. ${reason}`, error);
    }
  };
