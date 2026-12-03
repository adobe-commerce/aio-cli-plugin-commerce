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

import type {
  Preview,
  PreviewChange,
  PreviewTarget,
} from "@aio-cli-plugin-commerce/common/preview";

import type { CreateInput, Tenant } from "#lib/commerce-cloud-manager/types";

interface Target {
  orgId: string;
  baseUrl?: string;
  tenant?: Tenant;
  name?: string;
}

interface InstanceChange extends PreviewChange {
  request?: CreateInput;
  method?: string;
  endpoint?: string;
  path?: string;
  hasBody?: boolean;
}

interface InstanceTarget extends PreviewTarget {
  org: string;
  instance: { id: string | null; name: string | null; baseUrl: string | null };
}

/** The `--json` document of an instance command's `--dry-run`. */
export type InstancePreview = Preview<InstanceChange, InstanceTarget>;

/**
 * Builds the preview of a change to an instance, or to aio's config when `local` is set.
 *
 * @param target - The org and instance the change acts on.
 * @param changes - What would change.
 * @param local - Whether the change only writes aio's config file.
 */
export const preview = (
  target: Target,
  changes: InstanceChange[],
  local = false
) =>
  ({
    dryRun: true,
    target: {
      org: target.orgId,
      instance: {
        id: target.tenant?.tenantId ?? null,
        name: target.tenant?.name ?? target.name ?? null,
        baseUrl: target.baseUrl ?? null,
      },
      file: local
        ? (process.env.AIO_CONFIG_FILE ??
          path.join(
            process.env.XDG_CONFIG_HOME ?? path.join(homedir(), ".config"),
            process.env.AIO_CONFIG_KEY ?? "aio"
          ))
        : undefined,
    },
    changes,
    note: local
      ? "Local configuration preview; no file will be changed."
      : "Preview checked locally; server acceptance and permissions are not guaranteed.",
  }) satisfies InstancePreview;
