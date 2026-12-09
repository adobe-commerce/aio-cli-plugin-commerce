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

import path from "node:path";
import { isDeepStrictEqual } from "node:util";

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import {
  deleteAioConfig,
  readAioConfig,
  writeAioConfig,
} from "@adobe/aio-cli-lib-commerce/project";
import config from "@adobe/aio-lib-core-config";
import * as v from "valibot";

import { parseInstanceUrl } from "#lib/instance/context/url";

import type { Instance } from "@adobe/aio-cli-lib-commerce";
import type { Tenant } from "#lib/ccm/types";

// The key of the saved instance in aio's config, global or in a project's `.aio`.
const INSTANCE_KEY = "commerce.instance";

const orgIdSchema = v.pipe(v.string(), v.trim(), v.nonEmpty());

const savedSchema = v.variant("type", [
  v.object({
    orgId: orgIdSchema,
    baseUrl: v.string(),
    type: v.literal("saas"),
    tenantId: v.string(),
    // For display only. An entry saved before names were saved has none.
    name: v.optional(v.string()),
    region: v.string(),
    environment: v.string(),
  }),
  v.object({
    orgId: orgIdSchema,
    baseUrl: v.string(),
    type: v.literal("paas"),
  }),
]);

/** An instance `use` or the bind hook saves, with its Commerce Cloud Manager record when it is SaaS. */
type Selected = Instance &
  ({ type: "paas" } | { type: "saas"; tenantId: string; tenant: Tenant });

// The entry aio's config holds for an instance. A SaaS instance's name, region and environment come
// from its record.
const entryOf = (selected: Selected) => {
  const entry: v.InferOutput<typeof savedSchema> =
    selected.type === "paas"
      ? { orgId: selected.orgId, baseUrl: selected.baseUrl, type: "paas" }
      : {
          orgId: selected.orgId,
          baseUrl: selected.baseUrl,
          type: "saas",
          tenantId: selected.tenantId,
          name: selected.tenant.name,
          region: selected.tenant.region,
          environment: selected.tenant.type,
        };

  return entry;
};

/**
 * The instance saved for the app project at `root`: the one its `.aio` binds, else the global
 * selection. The `AIO_*` variables are never read.
 *
 * @param root - The folder whose `.aio` to read.
 *
 * @returns The instance and where it was saved, or `null` when none is.
 *
 * @throws {CommandError} `invalid-context` if the saved entry is not an instance.
 */
export const readSavedInstance = (root: string) => {
  const saved = readAioConfig(root, INSTANCE_KEY);

  if (saved === undefined) {
    return null;
  }

  const parsed = v.safeParse(savedSchema, saved.value);

  if (!parsed.success) {
    throw new CommandError({
      code: "invalid-context",
      message:
        saved.source === "local"
          ? `The instance ${path.join(root, ".aio")} selects is invalid.`
          : "The instance saved in aio's global config is invalid.",
      next: [
        saved.source === "local"
          ? {
              label: "Remove the invalid entry from .aio",
              command: ["aio", "config", "delete", INSTANCE_KEY, "--local"],
            }
          : {
              label: "Select an instance again",
              command: ["aio", "commerce", "instance", "use", "<instance>"],
            },
      ],
    });
  }

  // A saved URL that is not an instance's fails as it would when the user types it.
  const { baseUrl } = parseInstanceUrl(parsed.output.baseUrl);

  return { ...parsed.output, baseUrl, source: saved.source };
};

/**
 * The saved instance of the app project at `root`, as {@link readSavedInstance} reads it, when it
 * belongs to the organization aio is logged in to.
 *
 * @param root - The folder whose `.aio` to read.
 * @param readOrg - Reads the organization aio has selected, as the command's `readSelectedOrg` does.
 *
 * @throws {CommandError} `org-mismatch` if it belongs to another organization.
 */
export const getInstance = async (
  root: string,
  readOrg: () => Promise<string>
) => {
  const saved = readSavedInstance(root);

  if (saved !== null && saved.orgId !== (await readOrg())) {
    throw new CommandError({
      code: "org-mismatch",
      message: `The saved instance belongs to ${saved.orgId}, not to the organization aio is logged in to.`,
      next: [
        {
          label: "Select an instance of this organization",
          command: ["aio", "commerce", "instance", "use", "<instance>"],
        },
      ],
    });
  }

  return saved;
};

/**
 * The instance one of aio's config files holds, without failing on an entry that is not one. The
 * `AIO_*` variables are never read.
 *
 * @param scope - `local` for the `.aio` of the current folder, `global` for aio's global config.
 *
 * @returns The instance, or `null` when the file holds none or its entry is not an instance.
 */
export const readInstanceEntry = (scope: "local" | "global") => {
  const parsed = v.safeParse(savedSchema, config.get(INSTANCE_KEY, scope));

  return parsed.success ? parsed.output : null;
};

/**
 * The base URLs of the instances saved for the app project at `root` and globally, without failing
 * on an entry that is not an instance. The `AIO_*` variables are never read.
 *
 * @param root - The folder whose `.aio` to read.
 */
export const savedBaseUrls = (root: string) =>
  [
    readAioConfig(root, INSTANCE_KEY)?.value,
    config.get(INSTANCE_KEY, "global"),
  ].flatMap((value) => {
    const parsed = v.safeParse(savedSchema, value);

    return parsed.success ? [parsed.output.baseUrl] : [];
  });

/**
 * Saves an instance as the global selection. The global selection that was there before is kept
 * when it holds the same entry.
 *
 * @param selected - The instance, with its Commerce Cloud Manager record when it is SaaS.
 *
 * @returns Whether it changed, the instance as saved and the global selection before, if it was
 * valid.
 */
export const setInstance = (selected: Selected) => {
  const instance = entryOf(selected);
  const previous = readInstanceEntry("global");

  if (isDeepStrictEqual(previous, instance)) {
    return { outcome: "unchanged" as const, instance, previous };
  }

  config.set(INSTANCE_KEY, instance, false);

  return { outcome: "selected" as const, instance, previous };
};

/**
 * Clears the saved instance where {@link readSavedInstance} found it: the binding in the `.aio` of
 * the current folder, or the global selection.
 *
 * @param source - Where the instance was saved.
 */
export const clearInstance = (source: "local" | "global") => {
  if (source === "local") {
    unbindInstance(process.cwd());
  } else {
    config.delete(INSTANCE_KEY, false);
  }
};

/**
 * Binds an instance to the `.aio` at `root`, with the entry {@link setInstance} saves globally.
 *
 * @param root - The folder whose `.aio` to write.
 * @param selected - The instance, with its Commerce Cloud Manager record when it is SaaS.
 *
 * @returns The instance as bound.
 *
 * @throws {CommandError} `invalid-project-file` if the `.aio` has content aio can't parse.
 */
export const bindInstance = async (root: string, selected: Selected) => {
  const instance = entryOf(selected);

  await writeAioConfig(root, INSTANCE_KEY, instance);

  return instance;
};

/**
 * Clears the instance bound to the `.aio` at `root`. A `.aio` that binds nothing is left as it is.
 *
 * @param root - The folder whose `.aio` to write.
 */
export const unbindInstance = (root: string) => {
  deleteAioConfig(root, INSTANCE_KEY);
};
