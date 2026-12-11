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
import { instanceContext } from "@adobe/aio-cli-lib-commerce/output";

import { toProductName } from "#lib/ccm/words";
import { instanceArgs, InstanceCommand } from "#lib/instance/command";
import { instanceWord, nameInstance } from "#lib/instance/context/aliases";
import { resolveTenant, SOURCES } from "#lib/instance/context/resolve";
import { clearInstance, readSavedInstance } from "#lib/instance/context/store";
import {
  followStep,
  followTenant,
  readDeletedTenant,
} from "#lib/instance/lifecycle/wait";
import { previewTarget, REMOTE_NOTE } from "#lib/instance/preview";
import { instanceRows, toInstance } from "#lib/instance/rows";

/** Delete one checked managed instance, and clear the selection that names it. */
export default class Delete extends InstanceCommand<typeof Delete> {
  static override enableJsonFlag = true;
  static override summary =
    "Delete a SaaS Commerce instance and all of its data";
  static override description =
    "Without <instance>, it deletes the saved instance after you type its name on a terminal. Without a terminal, <instance> is required, even with --yes. When it deletes the saved instance, it clears the selection: the saved default, or the instance this project selects.";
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
      tenant: instance,
      baseUrl,
      source,
    } = await resolveTenant(args.instance, {
      ccm: this.ccm,
      readOrg: this.readOrg,
      input,
      diagnostics: this.diagnostics,
      command: this.input.command,
    });

    const named = await nameInstance(toInstance(instance), this.readOrg);

    if ((instance.projectCode ?? "") !== "") {
      throw new CommandError({
        code: "project-owned-instance",
        message: `${named} belongs to a Commerce project.`,
        hint: "Delete it through the project that owns it.",
        rows: [["Project", instance.projectCode ?? ""]],
      });
    }

    if (flags["dry-run"]) {
      return this.preview({
        target: previewTarget({
          orgId: await this.readSelectedOrg(),
          baseUrl,
          tenant: instance,
        }),
        changes: [
          {
            action: "delete",
            resource: "commerce-instance",
            id: instance.tenantId,
            summary: `Would delete ${named}.`,
            irreversible: true,
          },
        ],
        note: REMOTE_NOTE,
      });
    }

    const inferred = source === "local" || source === "global";

    const context = instanceContext({
      name: instance.name,
      baseUrl,
      source: inferred ? SOURCES[source] : undefined,
    });

    // With --yes no prompt runs, so the receipt alone names what was deleted.
    if (input.interactive && !flags.yes) {
      output.context([
        ...context,
        ["Environment", instance.type],
        ["Instance ID", instance.tenantId],
        ["Product", toProductName(instance.product)],
        ["Organization", instance.ownerId],
      ]);
    } else if (inferred) {
      output.context(context);
    }

    await this.confirm({
      action: "delete",
      target: named,
      effects: ["Deletes the instance and all of its data."],
      irreversible: true,
      typeToConfirm: instance.name,
    });

    // Read before the delete, so an invalid saved entry fails it before anything changed.
    const saved = readSavedInstance(process.cwd());

    this.diagnostics.debug("Deleting the instance", {
      tenantId: instance.tenantId,
    });

    await this.ccm.deleteTenant({ tenantId: instance.tenantId });

    if (
      saved !== null &&
      saved.orgId === instance.ownerId &&
      saved.baseUrl === baseUrl
    ) {
      this.diagnostics.debug("Clearing the saved instance", {
        source: saved.source,
      });

      clearInstance(saved.source);

      output.log.info(
        saved.source === "local"
          ? `${named} was the instance this project selects, so the project no longer selects it.`
          : `${named} was the selected instance, so the selection is cleared.`
      );
      output.next({
        label: "To select another instance, run",
        command: ["aio", "commerce", "instance", "use", "<instance>"],
      });
    }

    const word = await instanceWord(baseUrl, this.readOrg, args.instance);

    if (!flags.follow) {
      const state = await readDeletedTenant(this.ccm, instance);
      const deleted = state.state === "DEPROVISIONED";

      output.receipt(state.code, instanceRows(state));

      if (!deleted) {
        output.next(followStep(state, "gone", "option", word));
      }

      return {
        outcome: deleted ? "deleted" : "accepted",
        instance: toInstance(state),
      };
    }

    const followed = await this.follow(
      followTenant(this.ccm, instance, { operation: "delete", word })
    );

    output.receipt(followed.state.code, instanceRows(followed.state));

    return {
      outcome: followed.timedOut ? "accepted" : "deleted",
      instance: toInstance(followed.state),
      timedOut: followed.timedOut,
    };
  }
}
