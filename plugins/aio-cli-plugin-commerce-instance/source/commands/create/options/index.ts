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
import { createCommerceCloudManagerClient, offers } from "#lib/ccm/api-client";
import { toProductName } from "#lib/ccm/words";
import { InstanceCommand } from "#lib/instance/command";

import type { Availability } from "#lib/ccm/types";

/** Read creation capabilities and credits for the current organization. */
export default class CreateOptions extends InstanceCommand<
  typeof CreateOptions
> {
  static override enableJsonFlag = true;
  static override flags = commerceFlags.json;
  static override summary =
    "Show the options the organization can create instances with";
  static override description =
    "Each row is a region, product and environment create accepts, with its cloud providers, data packs and credits left.";
  static override examples = ["<%= config.bin %> <%= command.id %>"];

  override async run() {
    const client = createCommerceCloudManagerClient({
      auth: this.session,
      diagnostics: this.diagnostics,
    });

    this.diagnostics.debug(
      "Reading what the organization can create and its credits"
    );

    const [metadata, { credits }] = await Promise.all([
      client.getMetadata(),
      client.listTenants({ ownerId: getOrgId() }),
    ]);

    const reported = credits ?? [];
    const showCredits = reported.length > 0;

    const rows = metadata.regions.flatMap((region) =>
      region.products.flatMap((product) =>
        region.environments.map((environment) => {
          const offered = (entry: Availability) =>
            offers(entry, product, environment);

          const credit = reported.find(
            (entry) =>
              entry.product === product && entry.environment === environment
          );

          return {
            region: region.code,
            product,
            environment,
            cloudProviders: region.cloudProviders
              .filter(offered)
              .map(({ code }) => code),
            dataPacks: metadata.availableDataPacks
              .filter(offered)
              .map(({ code }) => code),
            credits:
              credit === undefined
                ? ""
                : `${credit.total - credit.used} of ${credit.total} left`,
          };
        })
      )
    );

    const columns = [
      "REGION",
      "PRODUCT",
      "ENVIRONMENT",
      "CLOUD PROVIDERS",
      "DATA PACKS",
    ];

    this.output.table(
      showCredits ? [...columns, "CREDITS"] : columns,
      rows.map((row) => {
        const cells = [
          row.region,
          toProductName(row.product),
          row.environment,
          row.cloudProviders.join(","),
          row.dataPacks.join(","),
        ];

        return showCredits ? [...cells, row.credits] : cells;
      })
    );

    this.output.next({
      label: "To create an instance, run",
      command: ["aio", "commerce", "instance", "create"],
    });

    return showCredits ? { ...metadata, credits: reported } : metadata;
  }
}
