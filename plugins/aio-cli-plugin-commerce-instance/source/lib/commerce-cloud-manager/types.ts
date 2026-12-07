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

import type { InferOutput } from "valibot";
import type {
  metadataSchema,
  tenantSchema,
} from "#lib/commerce-cloud-manager/schema";

/** Validated canonical resource identity and advertised capabilities from CCM. */
export type Tenant = InferOutput<typeof tenantSchema>;

/** Organization-aware creation capabilities returned by public CCM metadata. */
export type Metadata = InferOutput<typeof metadataSchema>;

/** Which products and environments a region, cloud provider or data pack is available for. */
export interface Availability {
  code: string;
  products: string[];
  environments: string[];
}

/** Products supported by standalone instance creation. */
type Product = Exclude<Tenant["product"], "CATALOG_LITE">;

/** Metadata-validated input for one standalone creation request. */
export interface CreateInput {
  name: string;
  description?: string;
  product: Product;
  type: string;
  region: string;
  cloudProvider: string;
  dataPack?: { code: string };
}
