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

import { createRequestHooks } from "@adobe/aio-cli-lib-commerce";

import * as endpoints from "#lib/ccm/endpoints";
import { toCommerceCloudManagerError } from "#lib/ccm/errors";
import { CommerceCloudManagerHttpClient } from "#lib/ccm/http-client";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { CommerceCloudManagerHttpClientParams } from "#lib/ccm/http-client";
import type { Availability } from "#lib/ccm/types";

type Endpoint<TArgs extends unknown[], TResult> = (
  httpClient: CommerceCloudManagerHttpClient,
  ...args: TArgs
) => Promise<TResult>;

const bind =
  <TArgs extends unknown[], TResult>(
    httpClient: CommerceCloudManagerHttpClient,
    endpoint: Endpoint<TArgs, TResult>
  ) =>
  async (...args: TArgs) => {
    try {
      return await endpoint(httpClient, ...args);
    } catch (error) {
      throw error instanceof Error ? toCommerceCloudManagerError(error) : error;
    }
  };

/**
 * Create a client for the public Commerce Cloud Manager API whose failures are CLI errors.
 *
 * @param params - The authentication of the requests, and the command's diagnostics, which log
 * each request.
 */
export const createCommerceCloudManagerClient = ({
  auth,
  diagnostics,
}: Pick<CommerceCloudManagerHttpClientParams, "auth"> & {
  diagnostics: Diagnostics;
}) => {
  const httpClient = new CommerceCloudManagerHttpClient({
    auth,
    fetchOptions: { hooks: createRequestHooks(diagnostics) },
  });

  return {
    listTenants: bind(httpClient, endpoints.listTenants),
    getTenant: bind(httpClient, endpoints.getTenant),
    getMetadata: bind(httpClient, endpoints.getMetadata),
    createTenant: bind(httpClient, endpoints.createTenant),
    deleteTenant: bind(httpClient, endpoints.deleteTenant),
  };
};

/** A Commerce Cloud Manager API client. */
export type CommerceCloudManagerClient = ReturnType<
  typeof createCommerceCloudManagerClient
>;

/**
 * Whether a region, cloud provider or data pack of the client's metadata is available for a
 * product in an environment.
 *
 * @param entry - The region, cloud provider or data pack.
 * @param product - The product, as Commerce Cloud Manager names it.
 * @param environment - The environment, as Commerce Cloud Manager names it.
 */
export const offers = (
  entry: Availability,
  product: string,
  environment: string
) =>
  entry.products.includes(product) && entry.environments.includes(environment);
