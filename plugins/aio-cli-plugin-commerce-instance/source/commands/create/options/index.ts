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
import { offers, toMetadataWords } from "#lib/commerce-cloud-manager/metadata";
import { productWord, toWord } from "#lib/commerce-cloud-manager/words";
import { InstanceCommand } from "#lib/instance/command";
import { nextStep } from "#lib/instance/next";

import type { Availability } from "#lib/commerce-cloud-manager/types";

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
    const client = createCommerceCloudManagerClient({ auth: this.session });

    const [metadata, listing] = await Promise.all([
      client.getMetadata(),
      client.listTenants({ ownerId: getOrgId() }),
    ]);

    const { regions, availableDataPacks } = toMetadataWords(metadata);

    const credits = (listing.credits ?? []).map(
      ({ product, environment, used, total }) => ({
        product: productWord(product),
        environment: toWord(environment),
        used,
        total,
      })
    );

    const showCredits = credits.length > 0;

    const rows = regions.flatMap((region) =>
      region.products.flatMap((product) =>
        region.environments.map((environment) => {
          const offered = (entry: Availability) =>
            offers(entry, product, environment);

          const credit = credits.find(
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
            dataPacks: availableDataPacks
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
          row.product,
          row.environment,
          row.cloudProviders.join(","),
          row.dataPacks.join(","),
        ];

        return showCredits ? [...cells, row.credits] : cells;
      })
    );

    this.output.log.info(
      nextStep("Create an instance.", ["commerce", "instance", "create"])
    );

    return showCredits
      ? { regions, availableDataPacks, credits }
      : { regions, availableDataPacks };
  }
}
