import { getOrgId, sessionAuth } from "#source/lib/auth/session";
import { createCommerceCloudManagerClient } from "#source/lib/commerce-cloud-manager/api-client";
import { InstanceCommand, instanceFlag } from "#source/lib/instance/command";
import {
  requireTenant,
  resolveInstance,
} from "#source/lib/instance/context/resolve";
import {
  followFlags,
  followTenant,
} from "#source/lib/instance/lifecycle/follow";
import { parseTimeout } from "#source/lib/instance/lifecycle/wait";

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

    const client = createCommerceCloudManagerClient({ auth: sessionAuth });

    const instance = await client.getTenant({
      ownerId: getOrgId(),
      tenantId: selected.tenantId,
    });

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
