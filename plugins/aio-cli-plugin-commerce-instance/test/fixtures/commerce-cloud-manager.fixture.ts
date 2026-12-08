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

import { http, HttpResponse } from "msw";

export const tenant = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  code: "tenant-code",
  cellCode: "na1",
  ownerId: "org@AdobeOrg",
  name: "test-instance",
  product: "COMMERCE_AS_A_CLOUD_SERVICE" as const,
  state: "READY",
  type: "PRODUCTION",
  region: "NA",
  cloudProvider: "AWS",
  userCanAccess: true,
  description: null,
  dataPack: null,
  projectCode: null,
  deprovisionedAt: null,
  serviceURLs: {
    rest: "https://na1.api.commerce.adobe.com/tenant-code",
    graphQL: "https://na1.api.commerce.adobe.com/tenant-code/graphql",
    admin: "https://na1.admin.commerce.adobe.com/tenant-code",
  },
};

const metadata = {
  regions: [
    {
      code: "NA",
      products: ["COMMERCE_AS_A_CLOUD_SERVICE", "COMMERCE_OPTIMIZER"],
      environments: ["SANDBOX", "PRODUCTION"],
      cloudProviders: [
        {
          code: "AWS",
          products: ["COMMERCE_AS_A_CLOUD_SERVICE", "COMMERCE_OPTIMIZER"],
          environments: ["SANDBOX", "PRODUCTION"],
        },
        {
          code: "AZURE",
          products: ["COMMERCE_AS_A_CLOUD_SERVICE"],
          environments: ["SANDBOX"],
        },
      ],
    },
  ],
  availableDataPacks: [
    {
      code: "ADOBE_STORE",
      products: ["COMMERCE_AS_A_CLOUD_SERVICE"],
      environments: ["SANDBOX"],
    },
  ],
};

export const commerceCloudManagerHandlers = [
  http.get("https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org", () =>
    HttpResponse.json({ tenants: [tenant] })
  ),
  http.get(
    "https://ccm.api.commerce.adobe.com/api/v1/tenants/:id/owner/:org",
    () => HttpResponse.json(tenant)
  ),
  http.get("https://ccm.api.commerce.adobe.com/api/v1/metadata", () =>
    HttpResponse.json(metadata)
  ),
];
