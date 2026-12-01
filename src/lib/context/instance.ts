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

import { InstanceError } from "#source/lib/cli/error";
import { normalizeBaseUrl } from "#source/lib/context/url";

/** A URL-only global selection guarded by the selected Console organization. */
export interface InstanceContext {
  orgId: string;
  baseUrl: string;
}

const instanceKey = "commerce.instance";

const orgSchema = pipe(string(), trim(), nonEmpty());

const contextSchema = object({ orgId: orgSchema, baseUrl: string() });

/** Read the global IMS organization, never the numeric Console identifier. */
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

/** Read and validate saved global context without enforcing current ownership. */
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

/** Read the default only when its organization matches the current selection. */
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

/** Save a normalized root globally without modifying project configuration. */
export const setInstance = (baseUrl: string) => {
  const value = { orgId: getOrgId(), baseUrl: normalizeBaseUrl(baseUrl) };

  config.set(instanceKey, value, false);

  return value;
};

/** Remove only the global instance default. */
export const clearInstance = () => {
  config.delete(instanceKey, false);
};
