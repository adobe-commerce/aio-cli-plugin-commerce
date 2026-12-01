import type { InferOutput } from "valibot";

import type {
  metadataSchema,
  tenantSchema,
} from "#source/lib/commerce-cloud-manager/schema";

/** Validated canonical resource identity and advertised capabilities from CCM. */
export type Tenant = InferOutput<typeof tenantSchema>;

/** Organization-aware creation capabilities returned by public CCM metadata. */
export type Metadata = InferOutput<typeof metadataSchema>;

/** Products supported by standalone instance creation. */
export type Product = Exclude<Tenant["product"], "CATALOG_LITE">;

/** Metadata-validated input for one standalone creation request. */
export interface CreateInput {
  name: string;
  description?: string;
  product: Product;
  type: string;
  region: string;
  dataPack?: { code: string };
}
