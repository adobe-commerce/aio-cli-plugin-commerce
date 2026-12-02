import {
  array,
  boolean,
  looseObject,
  nullish,
  optional,
  picklist,
  record,
  string,
} from "valibot";

/** Validate required public tenant fields while retaining service diagnostics. */
export const tenantSchema = looseObject({
  tenantId: string(),
  ownerId: string(),
  name: string(),
  code: string(),
  state: string(),
  product: picklist([
    "COMMERCE_AS_A_CLOUD_SERVICE",
    "COMMERCE_OPTIMIZER",
    "CATALOG_LITE",
  ]),
  serviceURLs: nullish(record(string(), string()), {}),
  userCanAccess: optional(boolean()),
  userCanAdminister: optional(boolean()),
  projectCode: optional(string()),
});

/** Validate the owner-scoped collection, including pending resources without URLs. */
export const listingSchema = looseObject({ tenants: array(tenantSchema) });

const availabilitySchema = looseObject({
  code: string(),
  products: array(string()),
  environments: array(string()),
});

/** Validate product, environment, region and data-pack compatibility metadata. */
export const metadataSchema = looseObject({
  regions: array(availabilitySchema),
  availableDataPacks: array(availabilitySchema),
});
