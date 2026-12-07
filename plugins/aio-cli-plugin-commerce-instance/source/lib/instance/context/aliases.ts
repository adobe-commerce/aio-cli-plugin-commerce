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

const ALIASES_KEY = "commerce.aliases";

const aliasesSchema = v.record(v.string(), v.string());

/**
 * The aliases saved on this computer, in aio's global config, each with the base URL it names.
 *
 * @throws {CommandError} `invalid-context` if the saved entry is not a list of aliases.
 */
export const readAliases = () => {
  const parsed = v.safeParse(
    aliasesSchema,
    config.get(ALIASES_KEY, "global") ?? {}
  );

  if (!parsed.success) {
    throw new CommandError({
      code: "invalid-context",
      message: "The instance aliases in aio's global config are invalid.",
      next: [
        {
          label: "Remove them",
          command: ["aio", "config", "delete", ALIASES_KEY, "--global"],
        },
      ],
    });
  }

  return new Map(Object.entries(parsed.output));
};

/**
 * The base URL that `selector` names: the selector itself when it is a URL, else the URL saved
 * for that alias. The URL is not validated here.
 *
 * @param selector - What the user passed as the instance.
 *
 * @throws {CommandError} `invalid-instance`, exit 2, if it is neither a URL nor an alias.
 */
export const selectorUrl = (selector: string) => {
  if (selector.includes("://")) {
    return selector;
  }

  const baseUrl = readAliases().get(selector);

  if (baseUrl === undefined) {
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
  }

  return baseUrl;
};

/**
 * Whether `name` can be an alias: letters, digits, dots, hyphens and underscores, so an alias never
 * reads as a URL.
 */
export const isAliasName = (name: string) => /^[\w.-]+$/u.test(name);

/**
 * Saves `name` as an alias of the instance at `baseUrl` in aio's global config, in place of the
 * instance it named before.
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

  config.set(ALIASES_KEY, Object.fromEntries(aliases), false);

  return {
    outcome: previous === null ? ("created" as const) : ("updated" as const),
    previous,
  };
};

/**
 * Removes the alias `name` from aio's global config.
 *
 * @returns Whether it changed, and the base URL the alias named, if it existed.
 */
export const removeAlias = (name: string) => {
  const aliases = readAliases();
  const baseUrl = aliases.get(name) ?? null;

  if (!aliases.delete(name)) {
    return { outcome: "unchanged" as const, baseUrl };
  }

  config.set(ALIASES_KEY, Object.fromEntries(aliases), false);

  return { outcome: "removed" as const, baseUrl };
};
