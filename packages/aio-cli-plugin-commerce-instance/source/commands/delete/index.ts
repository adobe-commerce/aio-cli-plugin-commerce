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

import { CommandError } from "@aio-cli-plugin-commerce/common/errors";
import {
  DEFAULT_FOLLOW_TIMEOUT_MS,
  dryRunFlag,
  followFlags,
  yesFlag,
} from "@aio-cli-plugin-commerce/common/flags";
import {
  answerOrExit,
  requireConfirmation,
} from "@aio-cli-plugin-commerce/common/prompts";
import type { PromptContext } from "@aio-cli-plugin-commerce/common/prompts";
import { confirm } from "@clack/prompts";

import { getOrgId } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import { InstanceCommand, instanceFlag } from "#lib/instance/command";
import { requireTenant, resolveInstance } from "#lib/instance/context/resolve";
import { followTenant } from "#lib/instance/lifecycle/follow";
import { preview } from "#lib/instance/preview";

const confirmDeletion = async (message: string, context: PromptContext) => {
  requireConfirmation(
    context,
    "Review `--dry-run`, then add `-y` to confirm this exact target."
  );

  return answerOrExit(
    await confirm({
      message,
      initialValue: false,
      input: context.output.stdin,
      output: context.output.stdout,
    })
  );
};

/** Delete one checked managed instance without changing the saved default. */
export default class Delete extends InstanceCommand<typeof Delete> {
  static override enableJsonFlag = true;
  static override description = "Delete one authorized SaaS Commerce instance";
  static override flags = {
    ...instanceFlag,
    ...dryRunFlag,
    ...followFlags,
    ...yesFlag,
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

    if ((instance.projectCode ?? "") !== "") {
      throw new CommandError({
        code: "project-owned-instance",
        message: "The instance belongs to a Commerce project.",
        hint: "Use the owning project's lifecycle instead of deleting it independently.",
      });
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

    if (!(flags.yes || (await confirmDeletion(message, this.promptContext)))) {
      return this.result({ cancelled: true, instance });
    }

    await client.deleteTenant({ tenantId: instance.tenantId });

    const result = flags.follow
      ? await followTenant(client, instance, {
          operation: "delete",
          timeoutMs: flags.timeout ?? DEFAULT_FOLLOW_TIMEOUT_MS,
          ...this.promptContext,
          baseUrl: target.baseUrl,
        })
      : { instance, completed: false, timedOut: false };

    return this.result({ ...result, accepted: true });
  }
}
