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

import type { Row } from "@adobe/aio-cli-lib-commerce/output";

import type { Tenant } from "#lib/commerce-cloud-manager/types";
import { productWord, stateWord } from "#lib/commerce-cloud-manager/words";
import { tenantBaseUrl } from "#lib/instance/context/url";

/**
 * The rows people read about an instance.
 *
 * @param tenant - The instance as CCM returned it.
 */
export const instanceRows = (tenant: Tenant) => {
  const rows: Row[] = [
    ["Name", tenant.name],
    ["ID", tenant.tenantId],
    ["State", stateWord(tenant.state)],
    ["Product", productWord(tenant.product)],
    ["Base URL", tenantBaseUrl(tenant) ?? "Not advertised yet"],
  ];

  return rows;
};
