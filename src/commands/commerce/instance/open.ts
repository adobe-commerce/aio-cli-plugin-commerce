import open from "open";

import { adminDestination } from "#source/lib/ccm/navigation";
import { InstanceCommand, instanceFlag } from "#source/lib/cli/command";
import { requireTenant, resolveInstance } from "#source/lib/context/resolve";

/** Open supported Admin navigation, or return its URL under JSON. */
export default class Open extends InstanceCommand {
  static override enableJsonFlag = true;
  static override description = "Open Commerce Admin in Adobe Experience Cloud";
  static override flags = { ...InstanceCommand.flags, ...instanceFlag };

  override async run() {
    const { flags } = await this.parse(Open);

    const tenant = await requireTenant(
      await resolveInstance(flags.instance, this.jsonEnabled())
    );

    const url = adminDestination(tenant);

    if (!this.jsonEnabled()) {
      await open(url, { wait: false });
    }

    return this.output({ url });
  }
}
