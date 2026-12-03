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

import config from "@adobe/aio-lib-core-config";
import { getCliEnv } from "@adobe/aio-lib-env";
import {
  createTokenReader,
  readContextName,
} from "@aio-cli-plugin-commerce/common/auth";
import {
  CommandError,
  EXIT_CODES,
} from "@aio-cli-plugin-commerce/common/errors";
import type { PromptContext } from "@aio-cli-plugin-commerce/common/prompts";
import {
  nonEmpty,
  object,
  optional,
  pipe,
  safeParse,
  string,
  trim,
} from "valibot";

const orgSchema = pipe(string(), trim(), nonEmpty());

/** Read the global IMS organization, never the numeric Console identifier. */
export const getOrgId = () => {
  const parsed = safeParse(orgSchema, config.get("console.org.code", "global"));

  if (!parsed.success) {
    throw new CommandError({
      code: "org-required",
      message: "No global Console organization is selected.",
      hint: "Run aio console org select first.",
      exitCode: EXIT_CODES.USAGE,
    });
  }

  return parsed.output;
};

const contextEnvSchema = object({ env: optional(string()) });

/**
 * Creates the aio session of one command. Each read checks the org and that the IMS context
 * belongs to aio's CLI environment, then reads a token as common's token reader does: renewed when
 * it expires, and from aio's browser login only where a prompt could run.
 *
 * @param prompts - The output and `--json` state of the command, which also prompts with it.
 */
export const createSession = (prompts: PromptContext) => {
  const readToken = createTokenReader(prompts);

  const getSession = async () => {
    const orgId = getOrgId();
    const env = getCliEnv();

    const contextName = await readContextName();

    const stored = safeParse(
      contextEnvSchema,
      config.get(`ims.contexts.${contextName}`)
    );

    if (stored.success && (stored.output.env ?? env) !== env) {
      throw new CommandError({
        code: "login-env-mismatch",
        message: "The aio login belongs to a different CLI environment.",
        hint: "Run aio login in the selected aio environment.",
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
    prompts,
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
