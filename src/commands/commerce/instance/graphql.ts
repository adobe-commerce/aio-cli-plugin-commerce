import { Args } from "@oclif/core";

import { executeRequest, readInput } from "../../../lib/api/request.ts";
import {
  InstanceCommand,
  instanceFlag,
  previewFlag,
} from "../../../lib/cli/command.ts";
import { resolveInstance } from "../../../lib/context/resolve.ts";

export default class Graphql extends InstanceCommand {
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

    const target = await resolveInstance(flags.instance);

    const data = await readInput(args.query);

    const result = await executeRequest({
      baseUrl: target.baseUrl,
      method: "POST",
      graphql: true,
      data,
      dryRun: flags["dry-run"],
    });

    this.output(result, flags.json);
  }
}
