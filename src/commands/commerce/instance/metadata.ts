import { sessionAuth } from "#source/lib/auth/session";
import { createCommerceCloudManagerClient } from "#source/lib/commerce-cloud-manager/api-client";
import { InstanceCommand } from "#source/lib/instance/command";

/** Read creation capabilities for the current organization. */
export default class Metadata extends InstanceCommand {
  static override enableJsonFlag = true;
  static override description = "Show available instance creation metadata";

  override async run() {
    await this.parse(Metadata);

    return this.output(
      await createCommerceCloudManagerClient({
        auth: sessionAuth,
      }).getMetadata()
    );
  }
}
