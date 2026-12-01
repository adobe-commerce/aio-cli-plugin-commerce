import { Args } from "@oclif/core";

import { executeRequest, readInput } from "#source/lib/instance/api/request";
import {
  InstanceCommand,
  instanceFlag,
  previewFlag,
} from "#source/lib/instance/command";
import { resolveInstance } from "#source/lib/instance/context/resolve";

/** Execute a GraphQL document through the authenticated Commerce transport. */
export default class Graphql extends InstanceCommand {
  static override enableJsonFlag = true;
  static override description =
    "Send an authenticated Commerce GraphQL query or mutation.";
  static override args = {
    query: Args.string({
      required: true,
      description: "GraphQL document or @file",
    }),
  };
  static override flags = {
    ...InstanceCommand.flags,
    ...instanceFlag,
    ...previewFlag,
  };

  override async run() {
    const { args, flags } = await this.parse(Graphql);

    const target = await resolveInstance(flags.instance, this.jsonEnabled());

    const data = await readInput(args.query);

    const result = await executeRequest({
      baseUrl: target.baseUrl,
      method: "POST",
      graphql: true,
      data,
      dryRun: flags["dry-run"],
      tenant: target.tenant,
    });

    return "dryRun" in result ? this.preview(result) : this.output(result);
  }
}
