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
import { tenantWords, wordOf } from "#lib/commerce-cloud-manager/words";
import { InstanceCommand } from "#lib/instance/command";
import { instanceUrls } from "#lib/instance/context/url";
import { followTenant } from "#lib/instance/lifecycle/wait";
import { followStep, nextStep } from "#lib/instance/next";
import { previewTarget, REMOTE_NOTE } from "#lib/instance/preview";
import { instanceRows } from "#lib/instance/rows";

import type { Row } from "@adobe/aio-cli-lib-commerce/output";

/** Submit one standalone instance creation, optionally following its exact identity. */
export default class Create extends InstanceCommand<typeof Create> {
  static override enableJsonFlag = true;
  static override summary =
    "Create a SaaS Commerce instance in the current organization";
  static override description =
    "On a terminal, it asks for the inputs you leave out. Without --follow, it returns as soon as the request is accepted, before the instance is ready.";
  static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --name <NAME> --environment sandbox \\\n  --region <REGION> --follow",
    "<%= config.bin %> <%= command.id %> --name <NAME> --product aco \\\n  --environment production --region <REGION> --dry-run",
  ];
  static override flags = {
    ...commerceFlags.json,
    ...commerceFlags.dryRun,
    ...commerceFlags.follow,
    name: Flags.string({ description: "The instance's name." }),
    product: Flags.option({
      description:
        "The product to create, Adobe Commerce as a Cloud Service (accs) or Adobe Commerce Optimizer (aco).",
      options: ["accs", "aco"] as const,
      default: "accs" as const,
    })(),
    environment: Flags.option({
      char: "e",
      aliases: ["env"],
      description: "The environment, sandbox or production.",
      options: ["sandbox", "production"] as const,
    })(),
    region: Flags.string({
      description:
        "The region. Run aio commerce instance create options to list them.",
    }),
    "cloud-provider": Flags.option({
      description:
        "The cloud provider. Without it, create takes the only one the region offers, else aws. Run aio commerce instance create options to see the ones each region offers.",
      options: ["aws", "azure"] as const,
    })(),
    "data-pack": Flags.string({
      description:
        "A data pack to install. Run aio commerce instance create options to list them.",
    }),
    description: Flags.string({ description: "The instance's description." }),
  };

  override async run() {
    const { flags, input, output } = this;

    input.require({
      name: flags.name,
      environment: flags.environment,
      region: flags.region,
    });

    const client = createCommerceCloudManagerClient({ auth: this.session });

    const { request, prompted } = await creationInput(
      flags,
      await client.getMetadata(),
      input
    );

    const environment = wordOf(request.type);
    const region = wordOf(request.region);
    const cloudProvider = wordOf(request.cloudProvider);

    const rows: Row[] = [
      ["Name", request.name],
      ["Product", flags.product],
      ["Environment", environment],
      ["Region", region],
      ["Cloud provider", cloudProvider],
      ["Data pack", request.dataPack?.code ?? "none"],
    ];

    if (flags["dry-run"]) {
      return this.preview({
        target: previewTarget({ orgId: getOrgId(), name: request.name }),
        changes: [
          {
            action: "create",
            resource: "commerce-instance",
            summary: `Would create ${request.name}.`,
            rows,
            request,
          },
        ],
        note: REMOTE_NOTE,
      });
    }

    if (prompted) {
      output.context(rows);
    }

    const submitted = await client.createTenant({
      ownerId: getOrgId(),
      input: request,
    });

    const again = nextStep("Run this again without prompts.", [
      "commerce",
      "instance",
      "create",
      "--name",
      request.name,
      "--product",
      flags.product,
      "--environment",
      environment,
      "--region",
      region,
      "--cloud-provider",
      cloudProvider,
      ...(request.dataPack === undefined
        ? []
        : ["--data-pack", request.dataPack.code]),
      ...(request.description === undefined
        ? []
        : ["--description", request.description]),
    ]);

    if (!flags.follow) {
      output.receipt(submitted.tenantId, instanceRows(submitted));

      if (prompted) {
        output.log.info(again);
      }

      const { label, command } = followStep(submitted, "ready");

      output.log.info(nextStep(`${label}.`, command));

      return { outcome: "accepted", instance: tenantWords(submitted) };
    }

    const followed = await this.follow(
      followTenant(client, submitted, { operation: "create" })
    );

    output.receipt(followed.state.tenantId, instanceRows(followed.state));

    if (prompted) {
      output.log.info(again);
    }

    const { baseUrl } = instanceUrls(followed.state);

    if (!followed.timedOut && baseUrl !== null) {
      output.log.info(
        nextStep("Select it for the commands that follow.", [
          "commerce",
          "instance",
          "use",
          baseUrl,
        ])
      );
    }

    return {
      outcome: followed.timedOut ? "accepted" : "created",
      instance: tenantWords(followed.state),
      timedOut: followed.timedOut,
    };
  }
}
