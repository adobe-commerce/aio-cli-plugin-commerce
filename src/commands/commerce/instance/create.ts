import { Flags } from "@oclif/core";

import { CcmClient } from "../../../lib/ccm/client.ts";
import { InstanceCommand, previewFlag } from "../../../lib/cli/command.ts";
import { creationInput } from "../../../lib/lifecycle/input.ts";
import { parseTimeout, waitForTenant } from "../../../lib/lifecycle/wait.ts";

export default class Create extends InstanceCommand {
  static override description = "Create a standalone SaaS Commerce instance";
  static override flags = {
    ...InstanceCommand.flags,
    ...previewFlag,
    name: Flags.string({ description: "Instance name" }),
    product: Flags.string({
      options: ["COMMERCE_AS_A_CLOUD_SERVICE", "COMMERCE_OPTIMIZER"],
      default: "COMMERCE_AS_A_CLOUD_SERVICE",
    }),
    type: Flags.string({ options: ["sandbox", "production"] }),
    region: Flags.string({ description: "Region code from instance metadata" }),
    "data-pack": Flags.string({
      description: "Optional compatible data pack code",
    }),
    description: Flags.string({ description: "Instance description" }),
    wait: Flags.boolean({ description: "Wait for READY" }),
    timeout: Flags.string({
      description: "Maximum wait duration (default: 20m)",
      dependsOn: ["wait"],
    }),
  };

  override async run() {
    const { flags } = await this.parse(Create);

    const timeoutMs = parseTimeout(flags.timeout ?? "20m");
    const client = new CcmClient();

    const request = await creationInput(flags, await client.metadata());

    if (flags["dry-run"]) {
      this.output(
        {
          dryRun: true,
          request,
          note: "Client-side preview; server acceptance and capacity are not guaranteed.",
        },
        flags.json
      );

      return;
    }

    const submitted = await client.create(request);

    const instance = flags.wait
      ? await waitForTenant(client, submitted, {
          operation: "create",
          timeoutMs,
        })
      : submitted;

    this.output({ instance, accepted: true }, flags.json);
  }
}
