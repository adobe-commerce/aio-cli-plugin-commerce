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

import { commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { Flags } from "@oclif/core";

import { creationInput } from "#commands/create/input";
import { getOrgId } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import { InstanceCommand } from "#lib/instance/command";
import { followTenant } from "#lib/instance/lifecycle/wait";
import { REMOTE_NOTE, previewTarget } from "#lib/instance/preview";
import { instanceRows } from "#lib/instance/rows";

/** Submit one standalone instance creation, optionally following its exact identity. */
export default class Create extends InstanceCommand<typeof Create> {
  static override enableJsonFlag = true;
  static override description = "Create a standalone SaaS Commerce instance";
  static override flags = {
    ...commerceFlags.dryRun,
    ...commerceFlags.follow,
    name: Flags.string({ description: "Instance name" }),
    product: Flags.string({
      options: ["COMMERCE_AS_A_CLOUD_SERVICE", "COMMERCE_OPTIMIZER"],
      default: "COMMERCE_AS_A_CLOUD_SERVICE",
    }),
    type: Flags.string({ options: ["sandbox", "production"] }),
    region: Flags.string({ description: "Region code from instance metadata" }),
    "data-pack": Flags.string({
      description: "Optional compatible data pack code",
    }),
    description: Flags.string({ description: "Instance description" }),
  };

  override async run() {
    const { flags, input, output } = this;

    input.require({
      name: flags.name,
      type: flags.type,
      region: flags.region,
    });

    const client = createCommerceCloudManagerClient({ auth: this.session });

    const request = await creationInput(
      flags,
      await client.getMetadata(),
      input
    );

    if (flags["dry-run"]) {
      return this.preview({
        target: previewTarget({ orgId: getOrgId(), name: request.name }),
        changes: [
          {
            action: "create",
            resource: "commerce-instance",
            summary: `Would create ${request.name}.`,
            rows: [
              ["Product", request.product],
              ["Type", request.type],
              ["Region", request.region],
            ],
            request,
          },
        ],
        note: REMOTE_NOTE,
      });
    }

    const submitted = await client.createTenant({
      ownerId: getOrgId(),
      input: request,
    });

    if (!flags.follow) {
      output.receipt(submitted.tenantId, instanceRows(submitted));

      return { outcome: "accepted", instance: submitted };
    }

    const followed = await this.follow(
      followTenant(client, submitted, { operation: "create" })
    );

    output.receipt(followed.state.tenantId, instanceRows(followed.state));

    return {
      outcome: followed.timedOut ? "accepted" : "created",
      instance: followed.state,
      timedOut: followed.timedOut,
    };
  }
}
