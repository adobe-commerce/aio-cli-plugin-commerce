import { CcmClient } from "../../../lib/ccm/client.ts";
import { InstanceCommand } from "../../../lib/cli/command.ts";

export default class Metadata extends InstanceCommand {
  static override description = "Show available instance creation metadata";

  override async run() {
    const { flags } = await this.parse(Metadata);

    this.output(await new CcmClient().metadata(), flags.json);
  }
}
