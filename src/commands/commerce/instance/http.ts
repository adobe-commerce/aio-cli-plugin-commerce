import { Args, Flags } from "@oclif/core";

import { executeRequest, readInput } from "../../../lib/api/request.ts";
import {
  InstanceCommand,
  instanceFlag,
  previewFlag,
} from "../../../lib/cli/command.ts";
import { resolveInstance } from "../../../lib/context/resolve.ts";

export default class Http extends InstanceCommand {
  static override description =
    "Send an authenticated Commerce REST or GraphQL request.";
  static override args = {
    method: Args.string({ required: true, description: "HTTP method" }),
    path: Args.string({ description: "REST path relative to V1" }),
  };
  static override flags = {
    ...InstanceCommand.flags,
    ...instanceFlag,
    ...previewFlag,
    data: Flags.string({ description: "Literal request body or @file" }),
    graphql: Flags.boolean({
      description: "Send a GraphQL query instead of a REST request",
    }),
    store: Flags.string({ description: "Store view code" }),
  };

  override async run() {
    const { args, flags } = await this.parse(Http);

    const target = await resolveInstance(flags.instance);

    const data =
      flags.data === undefined ? undefined : await readInput(flags.data);

    const result = await executeRequest({
      baseUrl: target.baseUrl,
      method: args.method,
      path: args.path,
      data,
      graphql: flags.graphql,
      store: flags.store,
      dryRun: flags["dry-run"],
    });

    this.output(result, flags.json);
  }
}
