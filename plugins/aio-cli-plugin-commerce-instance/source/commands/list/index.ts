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
import { createCommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import {
  PRODUCT_WORDS,
  productWord,
  STATES,
  toInstance,
  toWord,
} from "#lib/commerce-cloud-manager/words";
import { InstanceCommand } from "#lib/instance/command";
import { readAliases } from "#lib/instance/context/aliases";
import { readSavedInstance } from "#lib/instance/context/store";
import { instanceUrls } from "#lib/instance/context/url";
import { nextStep } from "#lib/instance/next";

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
    "Instances are sorted by name. SELECTED marks the instance that commands use when you don't name one.";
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
      parse: async (input) => input.toLowerCase(),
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

    const { tenants } = await createCommerceCloudManagerClient({
      auth: this.session,
    }).listTenants({ ownerId: orgId });

    const instances = tenants
      .filter(
        (tenant) =>
          (flags.product?.includes(productWord(tenant.product)) ?? true) &&
          (flags.state?.includes(toWord(tenant.state)) ?? true)
      )
      .map((tenant) => {
        const { baseUrl } = instanceUrls(tenant);

        return {
          ...toInstance(tenant),
          baseUrl,
          aliases: aliases.flatMap(([name, aliased]) =>
            aliased === baseUrl ? [name] : []
          ),
          selected: saved?.orgId === orgId && saved.baseUrl === baseUrl,
        };
      })
      .toSorted((a, b) => a.name.localeCompare(b.name));

    output.table(
      ["NAME", "STATE", "PRODUCT", "BASE URL", "ALIASES", "SELECTED"],
      instances.map((instance) => [
        instance.name,
        stateCell(instance.state),
        instance.product,
        instance.baseUrl ?? "none",
        instance.aliases.join(","),
        instance.selected ? { text: "yes", token: "success" } : "no",
      ])
    );

    if (instances.length === 0) {
      output.log.info(
        `No instances found in ${orgId}. ${nextStep("Create one.", ["commerce", "instance", "create"])}`
      );
    } else if (!instances.some((instance) => instance.selected)) {
      output.log.info(
        nextStep("Select the instance that commands use.", [
          "commerce",
          "instance",
          "use",
        ])
      );
    }

    return { instances };
  }
}
