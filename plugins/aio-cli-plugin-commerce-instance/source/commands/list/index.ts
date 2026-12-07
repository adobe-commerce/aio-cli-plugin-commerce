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

import { Flags } from "@oclif/core";

import { getOrgId } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import { InstanceCommand } from "#lib/instance/command";
import { readSavedInstance } from "#lib/instance/context/store";
import { tenantBaseUrl } from "#lib/instance/context/url";

/** Discover current-org instances without resolving or changing a default. */
export default class List extends InstanceCommand<typeof List> {
  static override enableJsonFlag = true;
  static override description =
    "List Commerce instances in the current organization";
  static override aliases = ["commerce:instance:ls"];
  static override flags = {
    product: Flags.string({
      options: ["COMMERCE_AS_A_CLOUD_SERVICE", "COMMERCE_OPTIMIZER"],
      description: "Filter by product",
    }),
    state: Flags.string({
      description: "Filter by CCM state",
      options: [
        "NOT_READY",
        "IN_PROGRESS",
        "PROVISIONED",
        "READY",
        "DEPROVISION_IN_PROGRESS",
        "DEPROVISIONED",
        "ERROR",
      ],
    }),
  };

  override async run() {
    const { flags, output } = this;
    const orgId = getOrgId();
    const saved = readSavedInstance(process.cwd());

    const { tenants } = await createCommerceCloudManagerClient({
      auth: this.session,
    }).listTenants({
      ownerId: orgId,
      product: flags.product,
      state: flags.state,
    });

    const instances = tenants
      .map((tenant) => {
        const baseUrl = tenantBaseUrl(tenant) ?? null;

        return {
          ...tenant,
          baseUrl,
          selected: saved?.orgId === orgId && saved.baseUrl === baseUrl,
        };
      })
      .toSorted((a, b) => a.name.localeCompare(b.name));

    output.table(
      ["NAME", "STATE", "PRODUCT", "BASE URL", "SELECTED"],
      instances.map((instance) => [
        instance.name,
        instance.state,
        instance.product,
        instance.baseUrl ?? "",
        instance.selected ? "yes" : "no",
      ])
    );

    return { instances };
  }
}
