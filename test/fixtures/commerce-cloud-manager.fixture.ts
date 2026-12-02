import { HttpResponse, http } from "msw";

export const tenant = {
  tenantId: "11111111-1111-4111-8111-111111111111",
  code: "tenant-code",
  ownerId: "org@AdobeOrg",
  name: "test-instance",
  product: "COMMERCE_AS_A_CLOUD_SERVICE" as const,
  state: "READY",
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

export const metadata = {
  regions: [
    {
      code: "NA",
      products: ["COMMERCE_AS_A_CLOUD_SERVICE", "COMMERCE_OPTIMIZER"],
      environments: ["SANDBOX", "PRODUCTION"],
    },
  ],
  availableDataPacks: [
    {
      code: "SAMPLE",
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
