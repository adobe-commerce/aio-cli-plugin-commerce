import config from "@adobe/aio-lib-core-config";

import { InstanceCommand } from "#source/lib/instance/command";
import { readInstance } from "#source/lib/instance/context/store";
import { deriveEndpoints } from "#source/lib/instance/context/url";

/** Inspect global selection without authentication or network access. */
export default class Where extends InstanceCommand {
  static override enableJsonFlag = true;
  static override description =
    "Show the stored global default without connecting";

  override async run() {
    await this.parse(Where);

    const orgId = config.get("console.org.code", "global") ?? null;
    const instance = readInstance() ?? null;

    const selectedStatus =
      instance?.orgId === orgId ? "selected" : "org-mismatch";

    return this.output({
      orgId,
      instance,
      status: instance === null ? "not-selected" : selectedStatus,
      endpoints: instance ? deriveEndpoints(instance.baseUrl) : null,
      endpointsVerified: false,
    });
  }
}
