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

import { CommandError, EXIT_CODES } from "@adobe-commerce/common/errors";
import config from "@adobe/aio-lib-core-config";
import { getCliEnv } from "@adobe/aio-lib-env";
import ims from "@adobe/aio-lib-ims";
import {
  nonEmpty,
  number,
  object,
  optional,
  pipe,
  safeParse,
  string,
  trim,
  union,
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

const sessionSchema = object({
  env: optional(string()),
  access_token: object({
    token: pipe(string(), nonEmpty()),
    expiry: union([number(), string()]),
  }),
});

/** Reuse the current cached IMS context, falling back only when no context is selected. */
export const getSession = async () => {
  const orgId = getOrgId();

  const env = getCliEnv();

  const current = await ims.context.getCurrent();

  const contextName = current === undefined || current === "" ? "cli" : current;

  const parsed = safeParse(
    sessionSchema,
    config.get(`ims.contexts.${contextName}`)
  );

  if (
    !parsed.success ||
    Number(parsed.output.access_token.expiry) <= Date.now() + 660_000 ||
    !Number.isFinite(Number(parsed.output.access_token.expiry))
  ) {
    throw new CommandError({
      code: "not-logged-in",
      message: "A current aio IMS user login is required.",
      hint: "Run aio login, then select the intended organization with aio console org select.",
    });
  }

  if (parsed.output.env !== undefined && parsed.output.env !== env) {
    throw new CommandError({
      code: "login-env-mismatch",
      message: "The aio login belongs to a different CLI environment.",
      hint: "Run aio login in the selected aio environment.",
    });
  }

  const accessToken = await ims.getToken(contextName, {});

  return {
    orgId,
    env,
    contextName,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "x-api-key":
        env === "prod" ? "aio-cli-console-auth" : "aio-cli-console-auth-stage",
    },
  };
};

/** Authenticate service requests with the current aio session, re-read before each request. */
export const sessionAuth = {
  getHeaders: async () => {
    const { headers } = await getSession();

    return headers;
  },
};
