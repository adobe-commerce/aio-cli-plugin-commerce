/*
 * Copyright 2026 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import { dryRunFlag } from "@aio-cli-plugin-commerce/common/flags";
import { Args, Flags } from "@oclif/core";

import { executeRequest, readInput } from "#lib/instance/api/request";
import { InstanceCommand, instanceFlag } from "#lib/instance/command";
import { resolveInstance } from "#lib/instance/context/resolve";

/** Execute a GraphQL document through the authenticated Commerce transport. */
export default class Graphql extends InstanceCommand<typeof Graphql> {
  static override enableJsonFlag = true;
  static override description = "Send a Commerce GraphQL query or mutation.";
  static override args = {
    query: Args.string({
      required: true,
      description: "GraphQL document or @file",
    }),
  };
  static override flags = {
    ...instanceFlag,
    ...dryRunFlag,
    admin: Flags.boolean({
      description: "Send GraphQL to the SaaS Admin API with your IMS login",
    }),
  };

  override async run() {
    const { args, flags } = this;

    const target = await resolveInstance(flags.instance, this.session);

    const data = await readInput(args.query);

    const result = await executeRequest({
      baseUrl: target.baseUrl,
      method: "POST",
      graphql: true,
      admin: flags.admin,
      data,
      dryRun: flags["dry-run"],
      tenant: target.tenant,
      session: this.session,
    });

    return "dryRun" in result ? this.preview(result) : this.result(result);
  }
}
