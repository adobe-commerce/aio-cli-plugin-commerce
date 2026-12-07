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

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { readAioConfig } from "@adobe/aio-cli-lib-commerce/project";
import config from "@adobe/aio-lib-core-config";
import * as v from "valibot";

import { getOrgId } from "#lib/auth/session";
import {
  parseInstanceUrl,
  saasEnvironmentSchema,
} from "#lib/instance/context/url";

/** The key of the saved instance in aio's config, global or in a project's `.aio`. */
export const INSTANCE_KEY = "commerce.instance";

const orgIdSchema = v.pipe(v.string(), v.trim(), v.nonEmpty());

const savedSchema = v.variant("type", [
  v.object({
    orgId: orgIdSchema,
    baseUrl: v.string(),
    type: v.literal("saas"),
    tenantId: v.string(),
    region: v.string(),
    environment: saasEnvironmentSchema,
  }),
  v.object({
    orgId: orgIdSchema,
    baseUrl: v.string(),
    type: v.literal("paas"),
  }),
]);

/** An instance as aio's config saves it, globally or in a project's `.aio`. */
export type SavedInstance = v.InferOutput<typeof savedSchema>;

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
          ? `The instance bound in ${path.join(root, ".aio")} is invalid.`
          : "The instance saved in aio's global config is invalid.",
      next: [
        saved.source === "local"
          ? {
              label: "Bind the app project to an instance again",
              command: ["aio", "commerce", "app", "associate"],
            }
          : {
              label: "Select an instance again",
              command: ["aio", "commerce", "instance", "use"],
            },
      ],
    });
  }

  // The URL decides the other fields, so they are read from it again rather than trusted.
  return {
    orgId: parsed.output.orgId,
    ...parseInstanceUrl(parsed.output.baseUrl),
    source: saved.source,
  };
};

/**
 * The saved instance of the app project at `root`, as {@link readSavedInstance} reads it, when it
 * belongs to the organization aio is logged in to.
 *
 * @param root - The folder whose `.aio` to read.
 *
 * @throws {CommandError} `org-mismatch` if it belongs to another organization.
 */
export const getInstance = (root: string) => {
  const saved = readSavedInstance(root);

  if (saved !== null && saved.orgId !== getOrgId()) {
    throw new CommandError({
      code: "org-mismatch",
      message: `The saved instance belongs to ${saved.orgId}, not to the organization aio is logged in to.`,
      next: [
        {
          label: "Select an instance of this organization",
          command: ["aio", "commerce", "instance", "use"],
        },
      ],
    });
  }

  return saved;
};

/**
 * Saves the instance at `baseUrl` as the global selection, with what its URL says about it. The
 * global selection that was there before is kept when it is the same instance.
 *
 * @param baseUrl - The instance's base URL.
 *
 * @returns Whether it changed, the instance and the global selection before, if it was valid.
 */
export const setInstance = (baseUrl: string) => {
  const instance = { orgId: getOrgId(), ...parseInstanceUrl(baseUrl) };
  const saved = v.safeParse(savedSchema, config.get(INSTANCE_KEY, "global"));
  const previous = saved.success ? saved.output : null;

  if (
    previous?.orgId === instance.orgId &&
    previous.baseUrl === instance.baseUrl
  ) {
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
  config.delete(INSTANCE_KEY, source === "local");
};
