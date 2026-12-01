import { CcmClient } from "#source/lib/ccm/client";
import { InstanceCommand, instanceFlag } from "#source/lib/cli/command";
import { requireTenant, resolveInstance } from "#source/lib/context/resolve";
import { followFlags, followTenant } from "#source/lib/lifecycle/follow";
import { parseTimeout } from "#source/lib/lifecycle/wait";

/** Read managed status once, or follow its exact canonical tenant identity. */
export default class Get extends InstanceCommand {
  static override enableJsonFlag = true;
  static override description = "Get the selected authorized CCM instance";
  static override flags = {
    ...InstanceCommand.flags,
    ...instanceFlag,
    ...followFlags,
  };

  override async run() {
    const { flags } = await this.parse(Get);

    const timeoutMs = parseTimeout(flags.timeout ?? "5m");

    const target = await resolveInstance(flags.instance, this.jsonEnabled());

    const selected = await requireTenant(target);

    const client = new CcmClient();

    const instance = await client.get(selected.tenantId);

    const result = flags.follow
      ? await followTenant(client, instance, {
          operation: "status",
          timeoutMs,
          json: this.jsonEnabled(),
          baseUrl: target.baseUrl,
        })
      : { instance };

    return this.output(result);
  }
}
