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

import {
  DEFAULT_FOLLOW_TIMEOUT_MS,
  followFlags,
} from "@aio-cli-plugin-commerce/common/flags";

import { getOrgId } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import { InstanceCommand, instanceFlag } from "#lib/instance/command";
import { requireTenant, resolveInstance } from "#lib/instance/context/resolve";
import { followTenant } from "#lib/instance/lifecycle/follow";

/** Read managed status once, or follow its exact canonical tenant identity. */
export default class Get extends InstanceCommand<typeof Get> {
  static override enableJsonFlag = true;
  static override description = "Get the selected authorized CCM instance";
  static override flags = {
    ...instanceFlag,
    ...followFlags,
  };

  override async run() {
    const { flags } = this;

    const target = await resolveInstance(flags.instance, this.session);

    const selected = await requireTenant(target, this.session);

    const client = createCommerceCloudManagerClient({ auth: this.session });

    const instance = await client.getTenant({
      ownerId: getOrgId(),
      tenantId: selected.tenantId,
    });

    const result = flags.follow
      ? await followTenant(client, instance, {
          operation: "status",
          timeoutMs: flags.timeout ?? DEFAULT_FOLLOW_TIMEOUT_MS,
          ...this.promptContext,
          baseUrl: target.baseUrl,
        })
      : { instance };

    return this.result(result);
  }
}
