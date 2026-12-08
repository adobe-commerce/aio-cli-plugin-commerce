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

import { getOrgId } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/ccm/api-client";
import {
  PRODUCT_WORDS,
  STATES,
  toInstance,
  toProductName,
  toProductWord,
  toWord,
} from "#lib/ccm/words";
import { InstanceCommand } from "#lib/instance/command";
import { readAliases } from "#lib/instance/context/aliases";
import { readSavedInstance } from "#lib/instance/context/store";
import { instanceUrls } from "#lib/instance/context/url";
import { adminDestination } from "#lib/instance/navigation";
import { linkUrl } from "#lib/instance/rows";

import type { Cell } from "@adobe/aio-cli-lib-commerce/output";

const stateCell = (state: string) => {
  if (state === "READY") {
    return { text: state, token: "success" } satisfies Cell;
  }

  if (state === "ERROR") {
    return { text: state, token: "error" } satisfies Cell;
  }

  return {
    text: state,
    token: state.startsWith("DEPROVISION") ? "muted" : "warning",
  } satisfies Cell;
};

/** Discover current-org instances without resolving or changing a default. */
export default class List extends InstanceCommand<typeof List> {
  static override enableJsonFlag = true;
  static override summary =
    "List the Commerce instances of the current organization";
  static override description =
    "Instances are sorted by name. On a terminal, the name of the instance that commands use here when you don't name one is green: the one associated with this workspace in .aio, or else the saved default. On a terminal that shows hyperlinks, the name of a ready instance links to the page open opens.";
  static override hiddenAliases = ["commerce:instance:ls"];
  static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --product accs --state ready,in-progress",
  ];
  static override flags = {
    ...commerceFlags.json,
    product: Flags.string({
      description:
        "Show only instances of these products, separated by commas.",
      options: Object.values(PRODUCT_WORDS),
      multiple: true,
      delimiter: ",",
      parse: async (input) => input.toLowerCase(),
    }),
    state: Flags.string({
      description: `Show only instances in these states, separated by commas: ${STATES.join(", ")}.`,
      multiple: true,
      delimiter: ",",
      parse: async (input) => toWord(input),
    }),
  };

  override async run() {
    const { flags, input, output } = this;
    const states: readonly string[] = STATES;

    input.require(
      {},
      (flags.state ?? []).flatMap((value) =>
        states.includes(value)
          ? []
          : [{ input: "state", value, allowed: STATES }]
      )
    );

    const orgId = getOrgId();
    const saved = readSavedInstance(process.cwd());
    const aliases = [...readAliases()];

    this.diagnostics.debug("Read the saved instance", {
      baseUrl: saved?.baseUrl ?? null,
      source: saved?.source ?? null,
    });
    this.diagnostics.debug("Listing the instances", { orgId });

    const { tenants } = await createCommerceCloudManagerClient({
      auth: this.session,
      diagnostics: this.diagnostics,
    }).listTenants({ ownerId: orgId });

    const listed = tenants
      .filter(
        (tenant) =>
          (flags.product?.includes(toProductWord(tenant.product)) ?? true) &&
          (flags.state?.includes(toWord(tenant.state)) ?? true)
      )
      .toSorted((a, b) => a.name.localeCompare(b.name))
      .map((tenant) => {
        const { baseUrl, experienceUrl } = instanceUrls(tenant);

        return {
          instance: {
            ...toInstance(tenant),
            baseUrl,
            experienceUrl,
            aliases: aliases.flatMap(([name, aliased]) =>
              aliased === baseUrl ? [name] : []
            ),
            selected: saved?.orgId === orgId && saved.baseUrl === baseUrl,
          },
          ui: tenant.state === "READY" ? adminDestination(tenant) : null,
        };
      });

    const instances = listed.map(({ instance }) => instance);

    this.diagnostics.debug("Filtered the instances", {
      received: tenants.length,
      listed: instances.length,
      product: flags.product ?? null,
      state: flags.state ?? null,
    });

    output.table(
      ["NAME", "STATE", "PRODUCT", "BASE URL", "ALIASES"],
      listed.map(({ instance, ui }) => [
        {
          text: instance.name,
          token: instance.selected ? "success" : undefined,
          href: ui ?? undefined,
        },
        stateCell(instance.state),
        toProductName(instance.product),
        linkUrl(instance.baseUrl),
        instance.aliases.length === 0
          ? { text: "none", token: "muted" }
          : instance.aliases.join(","),
      ])
    );

    if (instances.length === 0) {
      output.log.info(`No instances found in ${orgId}.`);
      output.next({
        label: "To create one, run",
        command: ["aio", "commerce", "instance", "create"],
      });
    } else if (!instances.some((instance) => instance.selected)) {
      output.next({
        label: "To select the instance that commands use, run",
        command: ["aio", "commerce", "instance", "use", "<instance>"],
      });
    }

    return { instances };
  }
}
