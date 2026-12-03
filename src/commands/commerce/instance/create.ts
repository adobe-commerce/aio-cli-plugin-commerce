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

import { Flags } from "@oclif/core";

import { getOrgId, sessionAuth } from "#source/lib/auth/session";
import { createCommerceCloudManagerClient } from "#source/lib/commerce-cloud-manager/api-client";
import { InstanceCommand, previewFlag } from "#source/lib/instance/command";
import {
  followFlags,
  followTenant,
} from "#source/lib/instance/lifecycle/follow";
import { creationInput } from "#source/lib/instance/lifecycle/input";
import { parseTimeout } from "#source/lib/instance/lifecycle/wait";
import { preview } from "#source/lib/instance/preview";

/** Submit one standalone instance creation, optionally following its exact identity. */
export default class Create extends InstanceCommand {
  static override enableJsonFlag = true;
  static override description = "Create a standalone SaaS Commerce instance";
  static override flags = {
    ...InstanceCommand.flags,
    ...previewFlag,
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
    const { flags } = await this.parse(Create);

    const timeoutMs = parseTimeout(flags.timeout ?? "5m");
    const client = createCommerceCloudManagerClient({ auth: sessionAuth });

    const request = await creationInput(
      flags,
      await client.getMetadata(),
      this.jsonEnabled()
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
          timeoutMs,
          json: this.jsonEnabled(),
        })
      : {
          instance: submitted,
          completed: submitted.state === "READY",
          timedOut: false,
        };

    return this.output({ ...result, accepted: true });
  }
}
