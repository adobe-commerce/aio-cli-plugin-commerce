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
import { createCommerceCloudManagerClient } from "#lib/ccm/api-client";
import { toInstance, toProductName } from "#lib/ccm/words";
import { instanceArgs, InstanceCommand } from "#lib/instance/command";
import { resolveTenant, SOURCES } from "#lib/instance/context/resolve";
import { clearInstance, readSavedInstance } from "#lib/instance/context/store";
import { followTenant, readDeletedTenant } from "#lib/instance/lifecycle/wait";
import { followStep } from "#lib/instance/next";
import { previewTarget, REMOTE_NOTE } from "#lib/instance/preview";
import { instanceRows, linkUrl } from "#lib/instance/rows";

/** Delete one checked managed instance, and clear the selection that names it. */
export default class Delete extends InstanceCommand<typeof Delete> {
  static override enableJsonFlag = true;
  static override summary =
    "Delete a SaaS Commerce instance and all of its data";
  static override description =
    "Without <instance>, it deletes the saved instance after you type its name on a terminal. Without a terminal, <instance> is required, even with --yes. When it deletes the saved instance, it clears the selection, in aio's global config or in the .aio of the current folder.";
  static override examples = [
    "<%= config.bin %> <%= command.id %> <INSTANCE> --dry-run",
    "<%= config.bin %> <%= command.id %> <INSTANCE>",
    "<%= config.bin %> <%= command.id %> <INSTANCE> --yes --follow",
  ];
  static override args = instanceArgs;
  static override flags = {
    ...commerceFlags.json,
    ...commerceFlags.dryRun,
    ...commerceFlags.follow,
    ...commerceFlags.yes,
  };

  override async run() {
    const { args, flags, input, output } = this;

    // Without a terminal to show it in, a saved instance never decides what gets deleted.
    input.require({ instance: args.instance });

    const {
      tenant: selected,
      baseUrl,
      source,
    } = await resolveTenant(args.instance, {
      session: this.session,
      input,
      output,
      diagnostics: this.diagnostics,
      command: this.input.command,
    });

    const client = createCommerceCloudManagerClient({
      auth: this.session,
      diagnostics: this.diagnostics,
    });

    this.diagnostics.debug("Reading the instance", {
      tenantId: selected.tenantId,
    });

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
          baseUrl,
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

    output.context([
      ["Instance", instance.name],
      ["Base URL", linkUrl(baseUrl)],
      ["Environment", instance.type],
      ["Instance ID", instance.tenantId],
      ["Product", toProductName(instance.product)],
      ["Organization", instance.ownerId],
      ["Source", SOURCES[source]],
    ]);

    await this.confirm({
      action: "delete",
      target: `${instance.name} (${baseUrl})`,
      effects: ["Deletes the instance and all of its data."],
      irreversible: true,
      typeToConfirm: instance.name,
    });

    // Read before the delete, so an invalid saved entry fails it before anything changed.
    const saved = readSavedInstance(process.cwd());

    this.diagnostics.debug("Deleting the instance", {
      tenantId: instance.tenantId,
    });

    await client.deleteTenant({ tenantId: instance.tenantId });

    if (
      saved !== null &&
      saved.orgId === instance.ownerId &&
      saved.baseUrl === baseUrl
    ) {
      this.diagnostics.debug("Clearing the saved instance", {
        source: saved.source,
      });

      clearInstance(saved.source);

      if (saved.source === "local") {
        output.log.info(
          `${instance.name} was the instance .aio selected, so .aio no longer selects it.`
        );
        output.next({
          label: "To bind the app project to another instance, run",
          command: ["aio", "commerce", "app", "associate"],
        });
      } else {
        output.log.info(
          `${instance.name} was the selected instance, so the selection is cleared.`
        );
        output.next({
          label: "To select another instance, run",
          command: ["aio", "commerce", "instance", "use", "<instance>"],
        });
      }
    }

    if (!flags.follow) {
      const state = await readDeletedTenant(client, instance);
      const deleted = state.state === "DEPROVISIONED";

      output.receipt(state.tenantId, instanceRows(state));

      if (!deleted) {
        output.next(followStep(state, "gone", "option"));
      }

      return {
        outcome: deleted ? "deleted" : "accepted",
        instance: toInstance(state),
      };
    }

    const followed = await this.follow(
      followTenant(client, instance, { operation: "delete" })
    );

    output.receipt(followed.state.tenantId, instanceRows(followed.state));

    return {
      outcome: followed.timedOut ? "accepted" : "deleted",
      instance: toInstance(followed.state),
      timedOut: followed.timedOut,
    };
  }
}
