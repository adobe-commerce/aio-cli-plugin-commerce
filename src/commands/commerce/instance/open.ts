import open from "open";

import { adminDestination } from "../../../lib/ccm/navigation.ts";
import { InstanceCommand, instanceFlag } from "../../../lib/cli/command.ts";
import {
  requireTenant,
  resolveInstance,
} from "../../../lib/context/resolve.ts";

export default class Open extends InstanceCommand {
  static override description = "Open Commerce Admin in Adobe Experience Cloud";
  static override flags = { ...InstanceCommand.flags, ...instanceFlag };

  override async run() {
    const { flags } = await this.parse(Open);

    const tenant = await requireTenant(await resolveInstance(flags.instance));

    const url = adminDestination(tenant);

    if (!flags.json) {
      await open(url, { wait: false });
    }

    this.output({ url }, flags.json);
  }
}
