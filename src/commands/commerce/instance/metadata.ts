import { CcmClient } from "#source/lib/ccm/client";
import { InstanceCommand } from "#source/lib/cli/command";

/** Read creation capabilities for the current organization. */
export default class Metadata extends InstanceCommand {
  static override enableJsonFlag = true;
  static override description = "Show available instance creation metadata";

  override async run() {
    await this.parse(Metadata);

    return this.output(await new CcmClient().metadata());
  }
}
