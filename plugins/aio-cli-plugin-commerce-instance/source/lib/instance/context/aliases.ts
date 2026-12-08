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

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import config from "@adobe/aio-lib-core-config";
import * as v from "valibot";

import { getOrgId } from "#lib/auth/session";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";

// Each organization's aliases are under its id. Aliases saved before that are strings next to them.
const ALIASES_KEY = "commerce.aliases";

const aliasesSchema = v.record(v.string(), v.string());
const byOrgSchema = v.record(v.string(), v.unknown());

const orgAliasesKey = () => `${ALIASES_KEY}.${getOrgId()}`;

/**
 * The aliases of the organization aio is logged in to, saved on this computer in aio's global
 * config, each with the base URL it names.
 *
 * @throws {CommandError} `org-required` if aio has no organization selected.
 * @throws {CommandError} `invalid-context` if the saved entry is not a list of aliases.
 */
export const readAliases = () => {
  const key = orgAliasesKey();
  const parsed = v.safeParse(aliasesSchema, config.get(key, "global") ?? {});

  if (!parsed.success) {
    throw new CommandError({
      code: "invalid-context",
      message: "The instance aliases in aio's global config are invalid.",
      next: [
        {
          label: "Remove them",
          command: ["aio", "config", "delete", key, "--global"],
        },
      ],
    });
  }

  return new Map(Object.entries(parsed.output));
};

/**
 * The base URL that `selector` names: the selector itself when it is a URL, else the URL saved
 * for that alias in the organization aio is logged in to. The URL is not validated here.
 *
 * @param selector - What the user passed as the instance.
 * @param diagnostics - The command's diagnostics, which log the alias and its organization.
 *
 * @throws {CommandError} `alias-org-mismatch` if it is an alias of another organization only.
 * @throws {CommandError} `invalid-instance`, exit 2, if it is neither a URL nor an alias.
 */
export const selectorUrl = (selector: string, diagnostics: Diagnostics) => {
  if (selector.includes("://")) {
    return selector;
  }

  const baseUrl = readAliases().get(selector);

  if (baseUrl !== undefined) {
    diagnostics.debug("Resolved the alias", {
      alias: selector,
      baseUrl,
      orgId: getOrgId(),
    });

    return baseUrl;
  }

  const byOrg = v.safeParse(byOrgSchema, config.get(ALIASES_KEY, "global"));

  const owner = byOrg.success
    ? Object.entries(byOrg.output).find(
        ([, aliases]) =>
          v.is(aliasesSchema, aliases) && Object.hasOwn(aliases, selector)
      )?.[0]
    : undefined;

  if (owner !== undefined) {
    throw new CommandError({
      code: "alias-org-mismatch",
      message: `${selector} is an alias in ${owner}, not in the organization aio is logged in to.`,
      next: [
        {
          label: "Switch to that organization",
          command: ["aio", "console", "org", "select", owner],
        },
        {
          label: "Save the alias in this organization",
          command: [
            "aio",
            "commerce",
            "instance",
            "alias",
            "<instance>",
            selector,
          ],
        },
      ],
      details: { alias: selector, orgId: owner },
    });
  }

  throw new CommandError({
    code: "invalid-instance",
    message: `${selector} is not a base URL or an alias.`,
    hint: "Name the instance by its base URL, such as https://na1.api.commerce.adobe.com/<tenant-id>, or by an alias saved on this computer.",
    next: [
      {
        label: "List the instances",
        command: ["aio", "commerce", "instance", "list"],
      },
    ],
    exit: "usage",
  });
};

/**
 * Whether `name` can be an alias: letters, digits, dots, hyphens and underscores, so an alias never
 * reads as a URL.
 */
export const isAliasName = (name: string) => /^[\w.-]+$/u.test(name);

/**
 * Saves `name` as an alias of the instance at `baseUrl` in aio's global config, for the
 * organization aio is logged in to, in place of the instance it named before.
 *
 * @returns Whether it changed, and the base URL the alias named before, if any.
 */
export const saveAlias = (name: string, baseUrl: string) => {
  const aliases = readAliases();
  const previous = aliases.get(name) ?? null;

  if (previous === baseUrl) {
    return { outcome: "unchanged" as const, previous };
  }

  aliases.set(name, baseUrl);

  config.set(orgAliasesKey(), Object.fromEntries(aliases), false);

  return {
    outcome: previous === null ? ("created" as const) : ("updated" as const),
    previous,
  };
};

/**
 * Removes the alias `name` of the organization aio is logged in to from aio's global config.
 *
 * @returns Whether it changed, and the base URL the alias named, if it existed.
 */
export const removeAlias = (name: string) => {
  const aliases = readAliases();
  const baseUrl = aliases.get(name) ?? null;

  if (!aliases.delete(name)) {
    return { outcome: "unchanged" as const, baseUrl };
  }

  config.set(orgAliasesKey(), Object.fromEntries(aliases), false);

  return { outcome: "removed" as const, baseUrl };
};
