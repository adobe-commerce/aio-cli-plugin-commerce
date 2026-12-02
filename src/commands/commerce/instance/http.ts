import { Args, Flags } from "@oclif/core";

import { executeRequest, readInput } from "#source/lib/instance/api/request";
import {
  InstanceCommand,
  instanceFlag,
  previewFlag,
} from "#source/lib/instance/command";
import { resolveInstance } from "#source/lib/instance/context/resolve";

/** Send one authenticated REST or GraphQL request without replaying mutations. */
export default class Http extends InstanceCommand {
  static override enableJsonFlag = true;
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
    admin: Flags.boolean({
      description: "Send GraphQL to the SaaS Admin API with your IMS login",
    }),
    store: Flags.string({ description: "Store view code" }),
  };

  override async run() {
    const { args, flags } = await this.parse(Http);

    const target = await resolveInstance(flags.instance, this.jsonEnabled());

    const data =
      flags.data === undefined ? undefined : await readInput(flags.data);

    const result = await executeRequest({
      baseUrl: target.baseUrl,
      method: args.method,
      path: args.path,
      data,
      graphql: flags.graphql,
      admin: flags.admin,
      store: flags.store,
      dryRun: flags["dry-run"],
      tenant: target.tenant,
    });

    return "dryRun" in result ? this.preview(result) : this.output(result);
  }
}
