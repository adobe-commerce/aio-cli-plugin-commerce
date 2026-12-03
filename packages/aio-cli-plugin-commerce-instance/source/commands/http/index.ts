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

/** Send one authenticated REST or GraphQL request without replaying mutations. */
export default class Http extends InstanceCommand<typeof Http> {
  static override enableJsonFlag = true;
  static override description =
    "Send an authenticated Commerce REST or GraphQL request.";
  static override args = {
    method: Args.string({ required: true, description: "HTTP method" }),
    path: Args.string({ description: "REST path relative to V1" }),
  };
  static override flags = {
    ...instanceFlag,
    ...dryRunFlag,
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
    const { args, flags } = this;

    const target = await resolveInstance(flags.instance, this.session);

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
      session: this.session,
    });

    return "dryRun" in result ? this.preview(result) : this.result(result);
  }
}
