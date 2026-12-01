import { confirm } from "@inquirer/prompts";
import { Flags } from "@oclif/core";

import { CcmClient } from "../../../lib/ccm/client.ts";
import {
  InstanceCommand,
  instanceFlag,
  previewFlag,
} from "../../../lib/cli/command.ts";
import { InstanceError } from "../../../lib/cli/error.ts";
import {
  requireTenant,
  resolveInstance,
} from "../../../lib/context/resolve.ts";
import { parseTimeout, waitForTenant } from "../../../lib/lifecycle/wait.ts";

const confirmDeletion = async (message: string) => {
  if (!process.stdin.isTTY) {
    throw new InstanceError(
      "CONFIRMATION_REQUIRED",
      "Deletion requires confirmation.",
      "Review --dry-run, then pass --yes to confirm this exact target.",
      2
    );
  }

  return await confirm({ message, default: false }, { output: process.stderr });
};

export default class Delete extends InstanceCommand {
  static override description = "Delete one authorized SaaS Commerce instance";
  static override flags = {
    ...InstanceCommand.flags,
    ...instanceFlag,
    ...previewFlag,
    yes: Flags.boolean({
      char: "y",
      description: "Accept the deletion confirmation",
    }),
    wait: Flags.boolean({ description: "Wait for deprovisioning" }),
    timeout: Flags.string({
      description: "Maximum wait duration (default: 20m)",
      dependsOn: ["wait"],
    }),
  };

  override async run() {
    const { flags } = await this.parse(Delete);

    const timeoutMs = parseTimeout(flags.timeout ?? "20m");

    const target = await resolveInstance(flags.instance);

    const selected = await requireTenant(target);

    const client = new CcmClient();

    const instance = await client.get(selected.tenantId);

    if (instance.projectCode !== undefined && instance.projectCode !== "") {
      throw new InstanceError(
        "PROJECT_OWNED_INSTANCE",
        "The instance belongs to a Commerce project.",
        "Use the owning project's lifecycle instead of deleting it independently."
      );
    }

    if (flags["dry-run"]) {
      this.output(
        {
          dryRun: true,
          instance,
          note: "Client-side preview; server permissions and delete protection still apply.",
        },
        flags.json
      );

      return;
    }

    const message = `Delete ${instance.name} (${instance.tenantId}) in ${instance.ownerId}?`;

    if (!(flags.yes || (await confirmDeletion(message)))) {
      this.output({ cancelled: true, instance }, flags.json);

      return;
    }

    await client.delete(instance.tenantId);

    const result = flags.wait
      ? await waitForTenant(client, instance, {
          operation: "delete",
          timeoutMs,
        })
      : instance;

    this.output(
      { instance: result, accepted: true, completed: flags.wait ?? false },
      flags.json
    );
  }
}
