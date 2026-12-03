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

import {
  DEFAULT_FOLLOW_TIMEOUT_MS,
  dryRunFlag,
  followFlags,
} from "@adobe-commerce/common/flags";
import { Flags } from "@oclif/core";

import { creationInput } from "#commands/create/input";
import { getOrgId, sessionAuth } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import { InstanceCommand } from "#lib/instance/command";
import { followTenant } from "#lib/instance/lifecycle/follow";
import { preview } from "#lib/instance/preview";

/** Submit one standalone instance creation, optionally following its exact identity. */
export default class Create extends InstanceCommand<typeof Create> {
  static override enableJsonFlag = true;
  static override description = "Create a standalone SaaS Commerce instance";
  static override flags = {
    ...dryRunFlag,
    ...followFlags,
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
    const { flags } = this;
    const client = createCommerceCloudManagerClient({ auth: sessionAuth });

    const request = await creationInput(
      flags,
      await client.getMetadata(),
      this.promptContext
    );

    if (flags["dry-run"]) {
      return this.preview(
        preview({ orgId: getOrgId(), name: request.name }, [
          {
            action: "create",
            resource: "commerce-instance",
            request,
          },
        ])
      );
    }

    const submitted = await client.createTenant({
      ownerId: getOrgId(),
      input: request,
    });

    const result = flags.follow
      ? await followTenant(client, submitted, {
          operation: "create",
          timeoutMs: flags.timeout ?? DEFAULT_FOLLOW_TIMEOUT_MS,
          ...this.promptContext,
        })
      : {
          instance: submitted,
          completed: submitted.state === "READY",
          timedOut: false,
        };

    return this.result({ ...result, accepted: true });
  }
}
