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
import {
  InstanceCommand,
  instanceArgs,
  instanceFlag,
} from "#lib/instance/command";
import { resolveTenant } from "#lib/instance/context/resolve";
import { tenantBaseUrl } from "#lib/instance/context/url";
import { followTenant, readDeletedTenant } from "#lib/instance/lifecycle/wait";
import { REMOTE_NOTE, previewTarget } from "#lib/instance/preview";
import { instanceRows } from "#lib/instance/rows";

/** Delete one checked managed instance without changing the saved default. */
export default class Delete extends InstanceCommand<typeof Delete> {
  static override enableJsonFlag = true;
  static override description = "Delete one authorized SaaS Commerce instance";
  static override args = instanceArgs;
  static override flags = {
    ...instanceFlag,
    ...commerceFlags.dryRun,
    ...commerceFlags.follow,
    ...commerceFlags.yes,
  };

  override async run() {
    const { flags, input, output } = this;
    const selector = this.args.instance ?? flags.instance;

    // Without a terminal to show it in, a saved instance never decides what gets deleted.
    input.require({ instance: selector });

    const selected = await resolveTenant(selector, {
      session: this.session,
      input,
      output,
    });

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
        target: previewTarget({
          orgId: getOrgId(),
          baseUrl: tenantBaseUrl(instance),
          tenant: instance,
        }),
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
      target: `${instance.name} (${tenantBaseUrl(instance) ?? instance.tenantId})`,
      irreversible: true,
    });

    await client.deleteTenant({ tenantId: instance.tenantId });

    if (!flags.follow) {
      const state = await readDeletedTenant(client, instance);

      output.receipt(state.tenantId, instanceRows(state));

      return {
        outcome: state.state === "DEPROVISIONED" ? "deleted" : "accepted",
        instance: state,
      };
    }

    const followed = await this.follow(
      followTenant(client, instance, { operation: "delete" })
    );

    output.receipt(followed.state.tenantId, instanceRows(followed.state));

    return {
      outcome: followed.timedOut ? "accepted" : "deleted",
      instance: followed.state,
      timedOut: followed.timedOut,
    };
  }
}
