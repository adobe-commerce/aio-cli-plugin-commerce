import config from "@adobe/aio-lib-core-config";

import { InstanceCommand } from "../../../lib/cli/command.ts";
import { readInstance } from "../../../lib/context/instance.ts";
import { deriveEndpoints } from "../../../lib/context/url.ts";

export default class Where extends InstanceCommand {
  static override description =
    "Show the stored global default without connecting";

  override async run() {
    const { flags } = await this.parse(Where);

    const orgId = config.get("console.org.code", "global") ?? null;
    const instance = readInstance() ?? null;

    const selectedStatus =
      instance?.orgId === orgId ? "selected" : "org-mismatch";

    this.output(
      {
        orgId,
        instance,
        status: instance === null ? "not-selected" : selectedStatus,
        endpoints: instance ? deriveEndpoints(instance.baseUrl) : null,
        endpointsVerified: false,
      },
      flags.json
    );
  }
}
