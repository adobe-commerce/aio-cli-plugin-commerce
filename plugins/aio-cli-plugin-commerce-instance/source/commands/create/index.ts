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
import { createCommerceCloudManagerClient } from "#lib/ccm/api-client";
import { toInstance, toProductName, toWord } from "#lib/ccm/words";
import { InstanceCommand } from "#lib/instance/command";
import { instanceUrls } from "#lib/instance/context/url";
import { followTenant } from "#lib/instance/lifecycle/wait";
import { followStep } from "#lib/instance/next";
import { previewTarget, REMOTE_NOTE } from "#lib/instance/preview";
import { instanceRows } from "#lib/instance/rows";

import type { Row } from "@adobe/aio-cli-lib-commerce/output";

// oclif checks `options` before `parse`, so these flags check their words here, in any case.
const parseWord =
  <const W extends string>(words: readonly W[]) =>
  async (input: string) => {
    const word = words.find((entry) => entry === input.toLowerCase());

    if (word === undefined) {
      throw new Error(`Expected ${input} to be one of: ${words.join(", ")}`);
    }

    return word;
  };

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
    product: Flags.custom<"accs" | "aco">({
      description:
        "The product to create, Adobe Commerce as a Cloud Service (accs) or Adobe Commerce Optimizer (aco).",
      default: "accs",
      helpValue: "accs|aco",
      parse: parseWord(["accs", "aco"]),
    })(),
    environment: Flags.custom<"sandbox" | "production">({
      char: "e",
      aliases: ["env"],
      description: "The environment, sandbox or production.",
      helpValue: "sandbox|production",
      parse: parseWord(["sandbox", "production"]),
    })(),
    region: Flags.string({
      description:
        "The region. Run aio commerce instance create options to list them.",
      parse: async (input) => toWord(input),
    }),
    "cloud-provider": Flags.custom<"aws" | "azure">({
      description:
        "The cloud provider. Without it, create takes the only one the region offers, else aws. Run aio commerce instance create options to see the ones each region offers.",
      helpValue: "aws|azure",
      parse: parseWord(["aws", "azure"]),
    })(),
    "data-pack": Flags.string({
      description:
        "A data pack to install. Run aio commerce instance create options to list them.",
      parse: async (input) => toWord(input),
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

    const client = createCommerceCloudManagerClient({
      auth: this.session,
      diagnostics: this.diagnostics,
    });

    this.diagnostics.debug("Reading what the organization can create");

    const { request, words, prompted } = await creationInput(
      flags,
      await client.getMetadata(),
      { input, diagnostics: this.diagnostics }
    );

    const rows: Row[] = [
      ["Name", request.name],
      ["Product", toProductName(request.product)],
      ["Environment", request.type],
      ["Region", request.region],
      ["Cloud provider", request.cloudProvider],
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

    this.diagnostics.debug("Creating the instance", { request });

    const submitted = await client.createTenant({
      ownerId: getOrgId(),
      input: request,
    });

    const again = {
      label: "To skip the prompts next time, run",
      command: [
        "aio",
        "commerce",
        "instance",
        "create",
        "--name",
        request.name,
        "--product",
        flags.product,
        "--environment",
        words.environment,
        "--region",
        words.region,
        "--cloud-provider",
        words.cloudProvider,
        ...(words.dataPack === undefined
          ? []
          : ["--data-pack", words.dataPack]),
        ...(request.description === undefined
          ? []
          : ["--description", request.description]),
      ],
    };

    if (!flags.follow) {
      output.receipt(submitted.tenantId, instanceRows(submitted));

      if (prompted) {
        output.next(again);
      }

      output.next(followStep(submitted, "ready", "option"));

      return { outcome: "accepted", instance: toInstance(submitted) };
    }

    const followed = await this.follow(
      followTenant(client, submitted, { operation: "create" })
    );

    output.receipt(followed.state.tenantId, instanceRows(followed.state));

    if (prompted) {
      output.next(again);
    }

    const { baseUrl } = instanceUrls(followed.state);

    if (!followed.timedOut && baseUrl !== null) {
      output.next({
        label: "To select it for the commands that follow, run",
        command: ["aio", "commerce", "instance", "use", baseUrl],
      });
    }

    return {
      outcome: followed.timedOut ? "accepted" : "created",
      instance: toInstance(followed.state),
      timedOut: followed.timedOut,
    };
  }
}
