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

import { createCommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import { productWord } from "#lib/commerce-cloud-manager/words";
import { InstanceCommand } from "#lib/instance/command";
import { nextStep } from "#lib/instance/next";

/** Read creation capabilities for the current organization. */
export default class CreateOptions extends InstanceCommand<
  typeof CreateOptions
> {
  static override enableJsonFlag = true;
  static override flags = commerceFlags.json;
  static override summary =
    "Show the options the organization can create instances with";
  static override description =
    "Each row is a region or a data pack, with the products and the environments it offers.";
  static override examples = ["<%= config.bin %> <%= command.id %>"];

  override async run() {
    const metadata = await createCommerceCloudManagerClient({
      auth: this.session,
    }).getMetadata();

    const entries = [
      ...metadata.regions.map((region) => ["region", region] as const),
      ...metadata.availableDataPacks.map(
        (pack) => ["data-pack", pack] as const
      ),
    ];

    this.output.table(
      ["KIND", "CODE", "PRODUCTS", "ENVIRONMENTS"],
      entries.map(([kind, entry]) => [
        kind,
        entry.code,
        entry.products.map((product) => productWord(product)).join(","),
        entry.environments.join(",").toLowerCase(),
      ])
    );

    this.output.log.info(
      nextStep("Create an instance.", ["commerce", "instance", "create"])
    );

    return metadata;
  }
}
