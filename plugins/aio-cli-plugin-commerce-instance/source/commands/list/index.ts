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
import { InstanceCommand, instanceFlag } from "#lib/instance/command";
import { normalizeBaseUrl, tenantBaseUrl } from "#lib/instance/context/url";

/** Discover current-org instances without resolving or changing a default. */
export default class List extends InstanceCommand<typeof List> {
  static override enableJsonFlag = true;
  static override description =
    "List Commerce instances in the current organization";
  static override aliases = ["commerce:instance:ls"];
  static override flags = {
    ...instanceFlag,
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

    const filter =
      flags.instance === undefined
        ? undefined
        : normalizeBaseUrl(flags.instance);

    const { tenants } = await createCommerceCloudManagerClient({
      auth: this.session,
    }).listTenants({
      ownerId: getOrgId(),
      product: flags.product,
      state: flags.state,
    });

    const instances =
      filter === undefined
        ? tenants
        : tenants.filter((tenant) => tenantBaseUrl(tenant) === filter);

    output.table(
      ["NAME", "STATE", "PRODUCT", "BASE URL"],
      instances.map((tenant) => [
        tenant.name,
        tenant.state,
        tenant.product,
        tenantBaseUrl(tenant) ?? "",
      ])
    );

    return { instances };
  }
}
