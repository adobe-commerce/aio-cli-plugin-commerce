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

import { CommandError, commerceFlags } from "@adobe/aio-cli-lib-commerce";

import { getOrgId } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import { InstanceCommand, instanceFlag } from "#lib/instance/command";
import { requireTenant, resolveInstance } from "#lib/instance/context/resolve";
import { followTenant, isComplete } from "#lib/instance/lifecycle/wait";
import { REMOTE_NOTE, previewTarget } from "#lib/instance/preview";
import { instanceRows } from "#lib/instance/rows";

/** Delete one checked managed instance without changing the saved default. */
export default class Delete extends InstanceCommand<typeof Delete> {
  static override enableJsonFlag = true;
  static override description = "Delete one authorized SaaS Commerce instance";
  static override flags = {
    ...instanceFlag,
    ...commerceFlags.dryRun,
    ...commerceFlags.follow,
    ...commerceFlags.yes,
  };

  override async run() {
    const { flags, input, output } = this;

    const target = await resolveInstance(flags.instance, this.session, input);

    const selected = await requireTenant(target, this.session);

    const client = createCommerceCloudManagerClient({ auth: this.session });

    const instance = await client.getTenant({
      ownerId: getOrgId(),
      tenantId: selected.tenantId,
    });

    if ((instance.projectCode ?? "") !== "") {
      throw new CommandError({
        code: "project-owned-instance",
        message: `${instance.name} belongs to a Commerce project.`,
        hint: "Delete it through the project that owns it.",
        rows: [["Project", instance.projectCode ?? ""]],
      });
    }

    if (flags["dry-run"]) {
      return this.preview({
        target: previewTarget({ ...target, tenant: instance }),
        changes: [
          {
            action: "delete",
            resource: "commerce-instance",
            id: instance.tenantId,
            summary: `Would delete ${instance.name}.`,
            irreversible: true,
          },
        ],
        note: REMOTE_NOTE,
      });
    }

    await this.confirm({
      action: "delete",
      target: `${instance.name} (${target.baseUrl})`,
      irreversible: true,
    });

    await client.deleteTenant({ tenantId: instance.tenantId });

    const followed = flags.follow
      ? await this.follow(
          followTenant(client, instance, {
            operation: "delete",
            baseUrl: target.baseUrl,
          })
        )
      : { state: instance, timedOut: false };

    output.receipt(followed.state.tenantId, instanceRows(followed.state));

    return {
      accepted: true,
      instance: followed.state,
      // Without --follow nothing has checked that the deletion ended.
      completed: flags.follow
        ? isComplete("delete", followed.state.state)
        : false,
      timedOut: followed.timedOut,
    };
  }
}
