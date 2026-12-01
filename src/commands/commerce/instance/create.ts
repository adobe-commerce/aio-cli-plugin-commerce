import { Flags } from "@oclif/core";

import { CcmClient } from "#source/lib/ccm/client";
import { InstanceCommand, previewFlag } from "#source/lib/cli/command";
import { preview } from "#source/lib/cli/preview";
import { getOrgId } from "#source/lib/context/instance";
import { followFlags, followTenant } from "#source/lib/lifecycle/follow";
import { creationInput } from "#source/lib/lifecycle/input";
import { parseTimeout } from "#source/lib/lifecycle/wait";

/** Submit one standalone instance creation, optionally following its exact identity. */
export default class Create extends InstanceCommand {
  static override enableJsonFlag = true;
  static override description = "Create a standalone SaaS Commerce instance";
  static override flags = {
    ...InstanceCommand.flags,
    ...previewFlag,
    ...followFlags,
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
  };

  override async run() {
    const { flags } = await this.parse(Create);

    const timeoutMs = parseTimeout(flags.timeout ?? "5m");
    const client = new CcmClient();

    const request = await creationInput(
      flags,
      await client.metadata(),
      this.jsonEnabled()
    );

    if (flags["dry-run"]) {
      return this.preview(
        preview({ orgId: getOrgId(), name: request.name }, [
          {
            action: "create",
            resource: "commerce-instance",
            request,
          },
        ])
      );
    }

    const submitted = await client.create(request);

    const result = flags.follow
      ? await followTenant(client, submitted, {
          operation: "create",
          timeoutMs,
          json: this.jsonEnabled(),
        })
      : {
          instance: submitted,
          completed: submitted.state === "READY",
          timedOut: false,
        };

    return this.output({ ...result, accepted: true });
  }
}
