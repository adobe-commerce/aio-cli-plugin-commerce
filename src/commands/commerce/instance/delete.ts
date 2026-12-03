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

import { confirm } from "@clack/prompts";
import { Flags } from "@oclif/core";

import { getOrgId, sessionAuth } from "#source/lib/auth/session";
import { CommandError } from "#source/lib/cli/error";
import { promptValue, requirePrompt } from "#source/lib/cli/interaction";
import { createCommerceCloudManagerClient } from "#source/lib/commerce-cloud-manager/api-client";
import {
  InstanceCommand,
  instanceFlag,
  previewFlag,
} from "#source/lib/instance/command";
import {
  requireTenant,
  resolveInstance,
} from "#source/lib/instance/context/resolve";
import {
  followFlags,
  followTenant,
} from "#source/lib/instance/lifecycle/follow";
import { parseTimeout } from "#source/lib/instance/lifecycle/wait";
import { preview } from "#source/lib/instance/preview";

const confirmDeletion = async (message: string, json: boolean) => {
  requirePrompt(json, "yes", true);

  return promptValue(
    await confirm({ message, initialValue: false, output: process.stdout })
  );
};

/** Delete one checked managed instance without changing the saved default. */
export default class Delete extends InstanceCommand {
  static override enableJsonFlag = true;
  static override description = "Delete one authorized SaaS Commerce instance";
  static override flags = {
    ...InstanceCommand.flags,
    ...instanceFlag,
    ...previewFlag,
    ...followFlags,
    yes: Flags.boolean({
      char: "y",
      description: "Accept the deletion confirmation",
    }),
  };

  override async run() {
    const { flags } = await this.parse(Delete);

    const timeoutMs = parseTimeout(flags.timeout ?? "5m");

    const target = await resolveInstance(flags.instance, this.jsonEnabled());

    const selected = await requireTenant(target);

    const client = createCommerceCloudManagerClient({ auth: sessionAuth });

    const instance = await client.getTenant({
      ownerId: getOrgId(),
      tenantId: selected.tenantId,
    });

    if ((instance.projectCode ?? "") !== "") {
      throw new CommandError(
        "PROJECT_OWNED_INSTANCE",
        "The instance belongs to a Commerce project.",
        "Use the owning project's lifecycle instead of deleting it independently."
      );
    }

    if (flags["dry-run"]) {
      return this.preview(
        preview({ ...target, tenant: instance }, [
          {
            action: "delete",
            resource: "commerce-instance",
            id: instance.tenantId,
          },
        ])
      );
    }

    const message = `Delete ${instance.name} (${instance.tenantId}) in ${instance.ownerId}?`;

    if (!(flags.yes || (await confirmDeletion(message, this.jsonEnabled())))) {
      return this.output({ cancelled: true, instance });
    }

    await client.deleteTenant({ tenantId: instance.tenantId });

    const result = flags.follow
      ? await followTenant(client, instance, {
          operation: "delete",
          timeoutMs,
          json: this.jsonEnabled(),
          baseUrl: target.baseUrl,
        })
      : { instance, completed: false, timedOut: false };

    return this.output({ ...result, accepted: true });
  }
}
