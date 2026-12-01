import type { InferOutput } from "valibot";

import type { metadataSchema, tenantSchema } from "./validation.ts";

export type Tenant = InferOutput<typeof tenantSchema>;

export type Metadata = InferOutput<typeof metadataSchema>;

export type Product = Exclude<Tenant["product"], "CATALOG_LITE">;

export interface CreateInput {
  name: string;
  description?: string;
  product: Product;
  type: string;
  region: string;
  dataPack?: { code: string };
}
