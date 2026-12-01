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

import { InstanceError } from "../cli/error.ts";
import { getOrgId } from "../context/instance.ts";

const sessionSchema = object({
  env: optional(string()),
  access_token: object({
    token: pipe(string(), nonEmpty()),
    expiry: union([number(), string()]),
  }),
});

export const getSession = async () => {
  const orgId = getOrgId();

  const env = getCliEnv();

  const parsed = safeParse(sessionSchema, config.get("ims.contexts.cli"));

  if (
    !parsed.success ||
    Number(parsed.output.access_token.expiry) <= Date.now() + 660_000 ||
    !Number.isFinite(Number(parsed.output.access_token.expiry))
  ) {
    throw new InstanceError(
      "LOGIN_REQUIRED",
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

  const accessToken = await ims.getToken("cli", {});

  return {
    orgId,
    env,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "x-api-key":
        env === "prod" ? "aio-cli-console-auth" : "aio-cli-console-auth-stage",
    },
  };
};
