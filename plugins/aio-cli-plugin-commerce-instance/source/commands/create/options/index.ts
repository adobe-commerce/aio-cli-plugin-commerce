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
import { productWord } from "#lib/commerce-cloud-manager/words";
import { InstanceCommand } from "#lib/instance/command";
import { nextStep } from "#lib/instance/next";

/** Read creation capabilities and credits for the current organization. */
export default class CreateOptions extends InstanceCommand<
  typeof CreateOptions
> {
  static override enableJsonFlag = true;
  static override flags = commerceFlags.json;
  static override summary =
    "Show the options the organization can create instances with";
  static override description =
    "Each row is a region, product and environment that create accepts, with the cloud providers and data packs it offers, and the credits left for that product and environment when Commerce Cloud Manager reports them.";
  static override examples = ["<%= config.bin %> <%= command.id %>"];

  override async run() {
    const client = createCommerceCloudManagerClient({ auth: this.session });

    const [metadata, { credits }] = await Promise.all([
      client.getMetadata(),
      client.listTenants({ ownerId: getOrgId() }),
    ]);

    const reported = credits ?? [];

    const rows = metadata.regions.flatMap((region) =>
      region.products.flatMap((product) =>
        region.environments.map((environment) => {
          const offers = (entry: {
            products: string[];
            environments: string[];
          }) =>
            entry.products.includes(product) &&
            entry.environments.includes(environment);

          const credit = reported.find(
            (entry) =>
              entry.product === product && entry.environment === environment
          );

          return [
            region.code,
            productWord(product),
            environment.toLowerCase(),
            region.cloudProviders
              .filter(offers)
              .map(({ code }) => code.toLowerCase())
              .join(","),
            metadata.availableDataPacks
              .filter(offers)
              .map(({ code }) => code)
              .join(","),
            ...(reported.length === 0
              ? []
              : [
                  credit === undefined
                    ? ""
                    : `${credit.total - credit.used} of ${credit.total} left`,
                ]),
          ];
        })
      )
    );

    this.output.table(
      [
        "REGION",
        "PRODUCT",
        "ENVIRONMENT",
        "CLOUD PROVIDERS",
        "DATA PACKS",
        ...(reported.length === 0 ? [] : ["CREDITS"]),
      ],
      rows
    );

    this.output.log.info(
      nextStep("Create an instance.", ["commerce", "instance", "create"])
    );

    return reported.length === 0
      ? metadata
      : { ...metadata, credits: reported };
  }
}
