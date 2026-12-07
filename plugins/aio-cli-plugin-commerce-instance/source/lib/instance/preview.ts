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

import { homedir } from "node:os";
import path from "node:path";

import { parseInstanceUrl } from "#lib/instance/context/url";

import type { Tenant } from "#lib/commerce-cloud-manager/types";

/** The org and instance a change acts on. */
interface Target {
  orgId?: string;
  baseUrl?: string;
  tenant?: Tenant;
  name?: string;
}

/** Where aio keeps its global config, which `use` writes. */
const globalConfigFile = () =>
  process.env.AIO_CONFIG_FILE ??
  path.join(
    process.env.XDG_CONFIG_HOME ?? path.join(homedir(), ".config"),
    process.env.AIO_CONFIG_KEY ?? "aio"
  );

/**
 * The target of an instance command's `--dry-run`: the org and the instance, and aio's global
 * config file when the change only writes that file.
 *
 * @param target - The org and instance the change acts on.
 * @param local - Whether the change only writes aio's config file.
 */
export const previewTarget = (target: Target, local = false) => ({
  org: target.orgId ?? null,
  instance: {
    id: target.tenant?.tenantId ?? null,
    name: target.tenant?.name ?? target.name ?? null,
    baseUrl: target.baseUrl ?? null,
    type:
      target.baseUrl === undefined
        ? null
        : parseInstanceUrl(target.baseUrl).type,
  },
  file: local ? globalConfigFile() : undefined,
});

/** The note of a preview of a CCM change, which CCM itself has not checked. */
export const REMOTE_NOTE =
  "CCM has not checked this request, so it may still refuse it.";
