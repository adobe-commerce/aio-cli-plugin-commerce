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
  union,
} from "valibot";

import { InstanceError } from "#source/lib/cli/error";
import { getOrgId } from "#source/lib/context/instance";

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
    throw new InstanceError(
      "not-logged-in",
      "A current aio IMS user login is required.",
      "Run aio login, then select the intended organization with aio console org select."
    );
  }

  if (parsed.output.env !== undefined && parsed.output.env !== env) {
    throw new InstanceError(
      "LOGIN_ENV_MISMATCH",
      "The aio login belongs to a different CLI environment.",
      "Run aio login in the selected aio environment."
    );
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
