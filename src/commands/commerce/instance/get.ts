import { CcmClient } from "../../../lib/ccm/client.ts";
import { InstanceCommand, instanceFlag } from "../../../lib/cli/command.ts";
import {
  requireTenant,
  resolveInstance,
} from "../../../lib/context/resolve.ts";

export default class Get extends InstanceCommand {
  static override description = "Get the selected authorized CCM instance";
  static override flags = { ...InstanceCommand.flags, ...instanceFlag };

  override async run() {
    const { flags } = await this.parse(Get);

    const target = await resolveInstance(flags.instance);

    const selected = await requireTenant(target);

    const instance = await new CcmClient().get(selected.tenantId);

    this.output({ instance }, flags.json);
  }
}
