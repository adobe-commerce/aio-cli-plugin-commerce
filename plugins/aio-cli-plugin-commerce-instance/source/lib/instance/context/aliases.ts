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
import { formatInstance } from "@adobe/aio-cli-lib-commerce/output";
import config from "@adobe/aio-lib-core-config";
import * as v from "valibot";

import { parseInstanceUrl } from "#lib/instance/context/url";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";

// Each organization's aliases are under its id.
const ALIASES_KEY = "commerce.aliases";

const aliasesSchema = v.record(v.string(), v.string());
const byOrgSchema = v.record(v.string(), v.unknown());

const orgAliasesKey = async (readOrg: () => Promise<string>) =>
  `${ALIASES_KEY}.${await readOrg()}`;

/**
 * The aliases of the organization aio is logged in to, saved on this computer in aio's global
 * config, each with the base URL it names.
 *
 * @param readOrg - Reads the organization aio has selected, as the command's `readSelectedOrg` does.
 *
 * @throws {CommandError} What `readOrg` throws, such as `org-required` or `not-logged-in`.
 * @throws {CommandError} `invalid-context` if the saved entry is not a list of aliases.
 */
export const readAliases = async (readOrg: () => Promise<string>) => {
  const key = await orgAliasesKey(readOrg);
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
 * Reads the aliases once, for a command that names many instances.
 *
 * @param readOrg - Reads the organization aio has selected, as the command's `readSelectedOrg` does.
 *
 * @returns A function that gives the aliases naming the instance at a base URL, or none for `null`.
 *
 * @throws {CommandError} As {@link readAliases} does.
 */
export const readAliasNames = async (readOrg: () => Promise<string>) => {
  const aliases = [...(await readAliases(readOrg))];

  return (baseUrl: string | null) =>
    aliases.flatMap(([name, aliased]) => (aliased === baseUrl ? [name] : []));
};

/**
 * The aliases that name the instance at `baseUrl` in the organization aio is logged in to.
 *
 * @param baseUrl - The instance's base URL, or `null` for an instance without one.
 * @param readOrg - Reads the organization aio has selected, as the command's `readSelectedOrg` does.
 *
 * @throws {CommandError} As {@link readAliases} does.
 */
export const aliasesOf = async (
  baseUrl: string | null,
  readOrg: () => Promise<string>
) => (await readAliasNames(readOrg))(baseUrl);

/**
 * How a message names an instance: its alias in the organization aio is logged in to, else its
 * name, with its tenant id, else its base URL, as core's `formatInstance` does.
 *
 * @param instance - The instance's base URL, `null` before Commerce Cloud Manager gives it one, and
 * its tenant id and name when they are known.
 * @param readOrg - Reads the organization aio has selected, as the command's `readSelectedOrg` does.
 *
 * @throws {CommandError} As {@link readAliases} does.
 */
export const nameInstance = async (
  instance: { baseUrl: string | null; tenantId?: string; name?: string },
  readOrg: () => Promise<string>
) =>
  formatInstance({
    ...instance,
    // Only a record without a base URL yet lacks one, and its tenant id shows in its place.
    baseUrl: instance.baseUrl ?? instance.tenantId ?? "",
    aliases: await aliasesOf(instance.baseUrl, readOrg),
  });

/**
 * The word a next step names the instance at `baseUrl` by: the alias the user gave, else its first
 * alias in the organization aio is logged in to, else its tenant id for SaaS, else its base URL.
 *
 * @param baseUrl - The instance's base URL.
 * @param readOrg - Reads the organization aio has selected, as the command's `readSelectedOrg` does.
 * @param given - What the user passed as the instance, if anything.
 *
 * @throws {CommandError} As {@link readAliases} does.
 */
export const instanceWord = async (
  baseUrl: string,
  readOrg: () => Promise<string>,
  given?: string
) => {
  const aliases = await aliasesOf(baseUrl, readOrg);

  const instance = parseInstanceUrl(baseUrl);

  return given !== undefined && aliases.includes(given)
    ? given
    : (aliases[0] ??
        (instance.type === "saas" ? instance.tenantId : instance.baseUrl));
};

/**
 * The base URL that the alias `name` names in the organization aio is logged in to. The URL is
 * not validated here.
 *
 * @param name - What the user passed as the instance.
 * @param resolver - The command's diagnostics, which log the alias and its organization, and its
 * org read.
 *
 * @returns The base URL, or `null` when `name` is no alias saved on this computer.
 *
 * @throws {CommandError} `alias-org-mismatch` if it is an alias of another organization only.
 */
export const aliasUrl = async (
  name: string,
  {
    diagnostics,
    readOrg,
  }: { diagnostics: Diagnostics; readOrg: () => Promise<string> }
) => {
  const orgAliases = await readAliases(readOrg);
  const baseUrl = orgAliases.get(name);

  if (baseUrl !== undefined) {
    diagnostics.debug("Resolved the alias", {
      alias: name,
      baseUrl,
      orgId: await readOrg(),
    });

    return baseUrl;
  }

  const byOrg = v.safeParse(byOrgSchema, config.get(ALIASES_KEY, "global"));

  const owner = byOrg.success
    ? Object.entries(byOrg.output).find(
        ([, aliases]) =>
          v.is(aliasesSchema, aliases) && Object.hasOwn(aliases, name)
      )?.[0]
    : undefined;

  if (owner !== undefined) {
    throw new CommandError({
      code: "alias-org-mismatch",
      message: `${name} is an alias in ${owner}, not in the organization aio is logged in to.`,
      next: [
        {
          label: "Switch to that organization",
          command: ["aio", "console", "org", "select", owner],
        },
        {
          label: "Save the alias in this organization",
          command: ["aio", "commerce", "instance", "alias", "<instance>", name],
        },
      ],
      details: { alias: name, orgId: owner },
    });
  }

  return null;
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
export const saveAlias = async (
  name: string,
  baseUrl: string,
  readOrg: () => Promise<string>
) => {
  const aliases = await readAliases(readOrg);
  const previous = aliases.get(name) ?? null;

  if (previous === baseUrl) {
    return { outcome: "unchanged" as const, previous };
  }

  aliases.set(name, baseUrl);

  config.set(await orgAliasesKey(readOrg), Object.fromEntries(aliases), false);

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
export const removeAlias = async (
  name: string,
  readOrg: () => Promise<string>
) => {
  const aliases = await readAliases(readOrg);
  const baseUrl = aliases.get(name) ?? null;

  if (!aliases.delete(name)) {
    return { outcome: "unchanged" as const, baseUrl };
  }

  config.set(await orgAliasesKey(readOrg), Object.fromEntries(aliases), false);

  return { outcome: "removed" as const, baseUrl };
};
