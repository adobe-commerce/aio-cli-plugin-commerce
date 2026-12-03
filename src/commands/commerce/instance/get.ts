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

import { getOrgId, sessionAuth } from "#source/lib/auth/session";
import { createCommerceCloudManagerClient } from "#source/lib/commerce-cloud-manager/api-client";
import { InstanceCommand, instanceFlag } from "#source/lib/instance/command";
import {
  requireTenant,
  resolveInstance,
} from "#source/lib/instance/context/resolve";
import {
  followFlags,
  followTenant,
} from "#source/lib/instance/lifecycle/follow";
import { parseTimeout } from "#source/lib/instance/lifecycle/wait";

/** Read managed status once, or follow its exact canonical tenant identity. */
export default class Get extends InstanceCommand {
  static override enableJsonFlag = true;
  static override description = "Get the selected authorized CCM instance";
  static override flags = {
    ...InstanceCommand.flags,
    ...instanceFlag,
    ...followFlags,
  };

  override async run() {
    const { flags } = await this.parse(Get);

    const timeoutMs = parseTimeout(flags.timeout ?? "5m");

    const target = await resolveInstance(flags.instance, this.jsonEnabled());

    const selected = await requireTenant(target);

    const client = createCommerceCloudManagerClient({ auth: sessionAuth });

    const instance = await client.getTenant({
      ownerId: getOrgId(),
      tenantId: selected.tenantId,
    });

    const result = flags.follow
      ? await followTenant(client, instance, {
          operation: "status",
          timeoutMs,
          json: this.jsonEnabled(),
          baseUrl: target.baseUrl,
        })
      : { instance };

    return this.output(result);
  }
}
