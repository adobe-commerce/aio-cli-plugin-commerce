import { Flags } from "@oclif/core";

import { CcmClient, tenantBaseUrl } from "#source/lib/ccm/client";
import { InstanceCommand, instanceFlag } from "#source/lib/cli/command";
import { normalizeBaseUrl } from "#source/lib/context/url";

/** Discover current-org instances without resolving or changing a default. */
export default class List extends InstanceCommand {
  static override enableJsonFlag = true;
  static override description =
    "List Commerce instances in the current organization";
  static override aliases = ["commerce:instance:ls"];
  static override flags = {
    ...InstanceCommand.flags,
    ...instanceFlag,
    product: Flags.string({
      options: ["COMMERCE_AS_A_CLOUD_SERVICE", "COMMERCE_OPTIMIZER"],
      description: "Filter by product",
    }),
    state: Flags.string({
      description: "Filter by CCM state",
      options: [
        "NOT_READY",
        "IN_PROGRESS",
        "PROVISIONED",
        "READY",
        "DEPROVISION_IN_PROGRESS",
        "DEPROVISIONED",
        "ERROR",
      ],
    }),
  };

  override async run() {
    const { flags } = await this.parse(List);

    const filter =
      flags.instance === undefined
        ? undefined
        : normalizeBaseUrl(flags.instance);

    const { tenants } = await new CcmClient().list(flags);

    const instances =
      filter === undefined
        ? tenants
        : tenants.filter((tenant) => tenantBaseUrl(tenant) === filter);

    return this.output({ instances });
  }
}
