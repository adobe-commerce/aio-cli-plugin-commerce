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
import { createCommerceCloudManagerClient } from "#lib/ccm/api-client";
import { toProductName } from "#lib/ccm/words";
import { instanceArgs, InstanceCommand } from "#lib/instance/command";
import { readAliases } from "#lib/instance/context/aliases";
import { resolveTenant, SOURCES } from "#lib/instance/context/resolve";
import { readSavedInstance } from "#lib/instance/context/store";
import { instanceUrls } from "#lib/instance/context/url";
import { followTenant } from "#lib/instance/lifecycle/wait";
import { followStep } from "#lib/instance/next";
import { linkUrl } from "#lib/instance/rows";

import type { Tenant } from "#lib/ccm/types";

// Every fact about the instance: Commerce Cloud Manager's record, and how this computer names and
// selects it.
const factsOf = (tenant: Tenant) => {
  const { baseUrl, adminUrl, experienceUrl, graphqlUrl, apiUrl } =
    instanceUrls(tenant);

  const saved = readSavedInstance(process.cwd());

  const selection =
    saved?.orgId === tenant.ownerId && saved.baseUrl === baseUrl
      ? saved.source
      : null;

  return {
    name: tenant.name,
    id: tenant.tenantId,
    state: tenant.state,
    product: tenant.product,
    environment: tenant.type,
    region: tenant.region,
    baseUrl,
    adminUrl,
    experienceUrl,
    graphqlUrl,
    apiUrl,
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

    const { tenant: selected, baseUrl } = await resolveTenant(
      this.args.instance,
      {
        session: this.session,
        input,
        output,
        diagnostics: this.diagnostics,
        command: this.input.command,
      }
    );

    const client = createCommerceCloudManagerClient({
      auth: this.session,
      diagnostics: this.diagnostics,
    });

    this.diagnostics.debug("Reading the instance", {
      tenantId: selected.tenantId,
    });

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

    this.diagnostics.debug("Built the URLs", {
      cellCode: followed.state.cellCode ?? null,
      serviceURLs: followed.state.serviceURLs,
      baseUrl: instance.baseUrl,
      adminUrl: instance.adminUrl,
      experienceUrl: instance.experienceUrl,
      graphqlUrl: instance.graphqlUrl,
      apiUrl: instance.apiUrl,
    });

    output.rows([
      ["Name", instance.name],
      ["ID", instance.id],
      ["State", instance.state],
      ["Product", toProductName(instance.product)],
      ["Environment", instance.environment],
      ["Region", instance.region],
      ["Base URL", linkUrl(instance.baseUrl)],
      ["Admin URL", linkUrl(instance.adminUrl)],
      ...(instance.experienceUrl === null
        ? []
        : [["Experience URL", linkUrl(instance.experienceUrl)] as const]),
      ["GraphQL URL", linkUrl(instance.graphqlUrl)],
      ["API URL", linkUrl(instance.apiUrl)],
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
      if (["NOT_READY", "IN_PROGRESS"].includes(instance.state)) {
        output.next(followStep(followed.state, "ready", "option"));
      } else if (instance.state === "READY") {
        output.next({
          label: "To open its Admin, run",
          command: ["aio", "commerce", "instance", "open", baseUrl],
        });
      }
    }

    return { instance, timedOut: followed.timedOut };
  }
}
