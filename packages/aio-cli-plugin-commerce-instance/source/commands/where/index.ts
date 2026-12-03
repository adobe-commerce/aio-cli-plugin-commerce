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

import { InstanceCommand } from "#lib/instance/command";
import { readInstance } from "#lib/instance/context/store";
import { deriveEndpoints } from "#lib/instance/context/url";

/** Inspect global selection without authentication or network access. */
export default class Where extends InstanceCommand<typeof Where> {
  static override enableJsonFlag = true;
  static override description =
    "Show the stored global default without connecting";

  override async run() {
    const orgId = config.get("console.org.code", "global") ?? null;
    const instance = readInstance() ?? null;

    const selectedStatus =
      instance?.orgId === orgId ? "selected" : "org-mismatch";

    return await Promise.resolve(
      this.result({
        orgId,
        instance,
        status: instance === null ? "not-selected" : selectedStatus,
        endpoints: instance ? deriveEndpoints(instance.baseUrl) : null,
        endpointsVerified: false,
      })
    );
  }
}
