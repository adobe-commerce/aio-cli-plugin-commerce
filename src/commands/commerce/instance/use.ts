import {
  InstanceCommand,
  instanceFlag,
  previewFlag,
} from "../../../lib/cli/command.ts";
import { setInstance } from "../../../lib/context/instance.ts";
import {
  resolveInstance,
  selectInstance,
} from "../../../lib/context/resolve.ts";

export default class Use extends InstanceCommand {
  static override description = "Select the global Commerce instance base URL";
  static override flags = {
    ...InstanceCommand.flags,
    ...instanceFlag,
    ...previewFlag,
  };

  override async run() {
    const { flags } = await this.parse(Use);

    const target =
      flags.instance === undefined
        ? await selectInstance()
        : await resolveInstance(flags.instance);

    const instance = flags["dry-run"]
      ? { orgId: target.orgId, baseUrl: target.baseUrl }
      : setInstance(target.baseUrl);

    this.output({ instance, dryRun: flags["dry-run"] }, flags.json);
  }
}
