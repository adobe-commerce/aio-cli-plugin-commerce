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
import { CommandError } from "@aio-cli-plugin-commerce/core/errors";
import {
  literal,
  nonEmpty,
  nullish,
  object,
  pipe,
  safeParse,
  string,
  trim,
  variant,
} from "valibot";

import { getOrgId } from "#lib/auth/session";
import {
  parseInstanceUrl,
  saasEnvironmentSchema,
} from "#lib/instance/context/url";

const instanceKey = "commerce.instance";

const orgIdSchema = pipe(string(), trim(), nonEmpty());

// aio's config drops keys whose value is null, so a saved PaaS instance has no tenantId, region or
// environment, and reading it gives them back as null.
const contextSchema = variant("type", [
  object({
    orgId: orgIdSchema,
    baseUrl: string(),
    type: literal("saas"),
    tenantId: string(),
    region: string(),
    environment: saasEnvironmentSchema,
  }),
  object({ orgId: orgIdSchema, baseUrl: string(), type: literal("paas") }),
]);

/** Read and validate saved global context without enforcing current ownership. */
export const readInstance = () => {
  const stored = config.get(instanceKey, "global");

  const parsed = safeParse(nullish(contextSchema), stored);

  if (!parsed.success) {
    throw new CommandError({
      code: "invalid-context",
      message: "The saved Commerce instance context is invalid.",
      hint: "Select it again with aio commerce instance use --instance <base-url>.",
    });
  }

  const value = parsed.output;

  // The URL decides the other fields, so they are read from it again rather than trusted.
  return value === undefined || value === null
    ? undefined
    : { orgId: value.orgId, ...parseInstanceUrl(value.baseUrl) };
};

/** Read the default only when its organization matches the current selection. */
export const getInstance = () => {
  const stored = readInstance();

  if (stored !== undefined && stored.orgId !== getOrgId()) {
    throw new CommandError({
      code: "org-mismatch",
      message: "The saved instance belongs to another Console organization.",
      hint: "Select an instance for the current organization with aio commerce instance use.",
    });
  }

  return stored;
};

/** Save a normalized root and what it says about the instance globally, without modifying project configuration. */
export const setInstance = (baseUrl: string) => {
  const value = { orgId: getOrgId(), ...parseInstanceUrl(baseUrl) };

  // aio's config deletes the null keys from the object it is given, so it gets a copy.
  config.set(instanceKey, { ...value }, false);

  return value;
};

/** Remove only the global instance default. */
export const clearInstance = () => {
  config.delete(instanceKey, false);
};
