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

import * as endpoints from "#source/lib/commerce-cloud-manager/endpoints";
import { toCommerceCloudManagerError } from "#source/lib/commerce-cloud-manager/errors";
import { CommerceCloudManagerHttpClient } from "#source/lib/commerce-cloud-manager/http-client";
import type { CommerceCloudManagerHttpClientParams } from "#source/lib/commerce-cloud-manager/http-client";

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

/** Create a client for the public Commerce Cloud Manager API whose failures are sanitized CLI errors. */
export const createCommerceCloudManagerClient = (
  params: CommerceCloudManagerHttpClientParams
) => {
  const httpClient = new CommerceCloudManagerHttpClient(params);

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
