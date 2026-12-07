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

import { commerceFlags } from "@adobe/aio-cli-lib-commerce";

import { getOrgId } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import {
  InstanceCommand,
  instanceArgs,
  instanceFlag,
} from "#lib/instance/command";
import { resolveTenant } from "#lib/instance/context/resolve";
import { followTenant, isComplete } from "#lib/instance/lifecycle/wait";
import { instanceRows } from "#lib/instance/rows";

/** Read managed status once, or follow its exact canonical tenant identity. */
export default class Get extends InstanceCommand<typeof Get> {
  static override enableJsonFlag = true;
  static override description = "Get the selected authorized CCM instance";
  static override args = instanceArgs;
  static override flags = {
    ...instanceFlag,
    ...commerceFlags.follow,
  };

  override async run() {
    const { flags, input, output } = this;

    const selected = await resolveTenant(this.args.instance ?? flags.instance, {
      session: this.session,
      input,
      output,
    });

    const client = createCommerceCloudManagerClient({ auth: this.session });

    const instance = await client.getTenant({
      ownerId: getOrgId(),
      tenantId: selected.tenantId,
    });

    if (!flags.follow) {
      output.rows(instanceRows(instance));

      return { instance };
    }

    const followed = await this.follow(
      followTenant(client, instance, {
        operation: "status",
      })
    );

    output.rows(instanceRows(followed.state));

    return {
      instance: followed.state,
      completed: isComplete("status", followed.state.state),
      timedOut: followed.timedOut,
    };
  }
}
