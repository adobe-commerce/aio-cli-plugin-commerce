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

import { getOrgId } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import type { Tenant } from "#lib/commerce-cloud-manager/types";
import { productWord, stateWord } from "#lib/commerce-cloud-manager/words";
import { InstanceCommand, instanceArgs } from "#lib/instance/command";
import { readAliases } from "#lib/instance/context/aliases";
import { SOURCES, resolveTenant } from "#lib/instance/context/resolve";
import { readSavedInstance } from "#lib/instance/context/store";
import { parseInstanceUrl, tenantBaseUrl } from "#lib/instance/context/url";
import { followTenant } from "#lib/instance/lifecycle/wait";
import { followStep, nextStep } from "#lib/instance/next";

// Every fact about the instance: Commerce Cloud Manager's record, what its base URL says, and how
// this computer names and selects it.
const factsOf = (tenant: Tenant) => {
  const baseUrl = tenantBaseUrl(tenant) ?? null;
  const url = baseUrl === null ? null : parseInstanceUrl(baseUrl);
  const saved = readSavedInstance(process.cwd());

  const selection =
    baseUrl !== null &&
    saved?.orgId === tenant.ownerId &&
    saved.baseUrl === baseUrl
      ? saved.source
      : null;

  return {
    name: tenant.name,
    id: tenant.tenantId,
    state: tenant.state,
    product: tenant.product,
    environment: url?.type === "saas" ? url.environment : null,
    region: url?.type === "saas" ? url.region : null,
    baseUrl,
    adminUrl: tenant.serviceURLs.admin ?? null,
    graphqlUrl: tenant.serviceURLs.graphQL ?? null,
    restUrl: tenant.serviceURLs.rest ?? null,
    aliases: [...readAliases()].flatMap(([name, aliased]) =>
      aliased === baseUrl ? [name] : []
    ),
    selected: selection !== null,
    selection,
  };
};

/** Show every fact about one instance once, or follow its state. */
export default class Info extends InstanceCommand<typeof Info> {
  static override enableJsonFlag = true;
  static override summary = "Show the facts about a SaaS Commerce instance";
  static override description =
    "It shows the instance's state, product, environment, region, URLs and aliases, and whether it is selected. Without <instance>, it shows the saved instance.";
  static override usage = [
    "<%= command.id %> [INSTANCE] [--json]",
    "<%= command.id %> [INSTANCE] --follow [--timeout <duration>]",
  ];
  static override examples = [
    "<%= config.bin %> <%= command.id %> <INSTANCE>",
    "<%= config.bin %> <%= command.id %> <INSTANCE> --follow",
  ];
  static override args = instanceArgs;
  static override flags = {
    ...commerceFlags.json,
    ...commerceFlags.follow,
    follow: {
      ...commerceFlags.follow.follow,
      description: "Read the state until the instance is ready or deleted.",
    },
  };

  override async run() {
    const { flags, input, output } = this;

    const { tenant: selected } = await resolveTenant(this.args.instance, {
      session: this.session,
      input,
      output,
    });

    const client = createCommerceCloudManagerClient({ auth: this.session });

    const initial = await client.getTenant({
      ownerId: getOrgId(),
      tenantId: selected.tenantId,
    });

    const followed = flags.follow
      ? await this.follow(
          followTenant(client, initial, { operation: "status" })
        )
      : { state: initial, timedOut: undefined };

    const instance = factsOf(followed.state);

    output.rows([
      ["Name", instance.name],
      ["ID", instance.id],
      ["State", stateWord(instance.state)],
      ["Product", productWord(instance.product)],
      ["Environment", instance.environment ?? "unknown"],
      ["Region", instance.region ?? "unknown"],
      ["Base URL", instance.baseUrl ?? "not advertised yet"],
      ["Admin URL", instance.adminUrl ?? "none"],
      ["GraphQL URL", instance.graphqlUrl ?? "none"],
      ["REST URL", instance.restUrl ?? "none"],
      [
        "Aliases",
        instance.aliases.length === 0 ? "none" : instance.aliases.join(", "),
      ],
      [
        "Selected",
        instance.selection === null
          ? "no"
          : `yes, ${SOURCES[instance.selection]}`,
      ],
    ]);

    if (!flags.follow) {
      if (instance.baseUrl === null) {
        const { label, command } = followStep(followed.state, "ready");

        output.log.info(nextStep(`${label}.`, command));
      } else if (
        instance.state === "READY" &&
        instance.product === "COMMERCE_AS_A_CLOUD_SERVICE"
      ) {
        output.log.info(
          nextStep("Open its Admin.", [
            "commerce",
            "instance",
            "open",
            instance.baseUrl,
          ])
        );
      }
    }

    return { instance, timedOut: followed.timedOut };
  }
}
