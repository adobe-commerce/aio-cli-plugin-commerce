import config from "@adobe/aio-lib-core-config";
import {
  nonEmpty,
  nullish,
  object,
  pipe,
  safeParse,
  string,
  trim,
} from "valibot";

import { InstanceError } from "../cli/error.ts";
import { normalizeBaseUrl } from "./url.ts";

export interface InstanceContext {
  orgId: string;
  baseUrl: string;
}

const instanceKey = "commerce.instance";

const orgSchema = pipe(string(), trim(), nonEmpty());

const contextSchema = object({ orgId: orgSchema, baseUrl: string() });

export const getOrgId = () => {
  const parsed = safeParse(orgSchema, config.get("console.org.code", "global"));

  if (!parsed.success) {
    throw new InstanceError(
      "ORG_REQUIRED",
      "No global Console organization is selected.",
      "Run aio console org select first.",
      2
    );
  }

  return parsed.output;
};

export const readInstance = () => {
  const stored = config.get(instanceKey, "global");

  const parsed = safeParse(nullish(contextSchema), stored);

  if (!parsed.success) {
    throw new InstanceError(
      "INVALID_CONTEXT",
      "The saved Commerce instance context is invalid.",
      "Select it again with aio commerce instance use --instance <base-url>."
    );
  }

  const value = parsed.output;

  return value === undefined || value === null
    ? undefined
    : { orgId: value.orgId, baseUrl: normalizeBaseUrl(value.baseUrl) };
};

export const getInstance = () => {
  const stored = readInstance();

  if (stored !== undefined && stored.orgId !== getOrgId()) {
    throw new InstanceError(
      "ORG_MISMATCH",
      "The saved instance belongs to another Console organization.",
      "Select an instance for the current organization with aio commerce instance use."
    );
  }

  return stored;
};

export const setInstance = (baseUrl: string) => {
  const value = { orgId: getOrgId(), baseUrl: normalizeBaseUrl(baseUrl) };

  config.set(instanceKey, value, false);

  return value;
};

export const clearInstance = () => {
  config.delete(instanceKey, false);
};
