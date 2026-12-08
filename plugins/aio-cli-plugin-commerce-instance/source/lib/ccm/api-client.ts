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

import { createRequestHooks, readCliEnv } from "@adobe/aio-cli-lib-commerce";
import ky from "ky";

import * as endpoints from "#lib/ccm/endpoints";
import { toCommerceCloudManagerError } from "#lib/ccm/errors";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { KyInstance } from "ky";
import type { Session } from "#lib/auth/session";
import type { Availability } from "#lib/ccm/types";

type Endpoint<TArgs extends unknown[], TResult> = (
  http: KyInstance,
  ...args: TArgs
) => Promise<TResult>;

const bind =
  <TArgs extends unknown[], TResult>(
    http: KyInstance,
    endpoint: Endpoint<TArgs, TResult>
  ) =>
  async (...args: TArgs) => {
    try {
      return await endpoint(http, ...args);
    } catch (error) {
      throw error instanceof Error ? toCommerceCloudManagerError(error) : error;
    }
  };

/**
 * Create a client for the public Commerce Cloud Manager API of aio's CLI environment, whose
 * failures are CLI errors.
 *
 * @param params - The session that authenticates each request, and the command's diagnostics,
 * which log each request.
 */
export const createCommerceCloudManagerClient = ({
  auth,
  diagnostics,
}: {
  auth: Session;
  diagnostics: Diagnostics;
}) => {
  const requestHooks = createRequestHooks(diagnostics);

  const http = ky.create({
    prefix:
      readCliEnv() === "stage"
        ? "https://ccm-stage.api.commerce.adobe.com/api/v1"
        : "https://ccm.api.commerce.adobe.com/api/v1",
    hooks: {
      ...requestHooks,
      beforeRequest: [
        async ({ request }) => {
          for (const [name, value] of Object.entries(await auth.getHeaders())) {
            request.headers.set(name, value);
          }
        },
        ...requestHooks.beforeRequest,
      ],
    },
    redirect: "error",
    // Only a follow's reads retry, with the options core gives them; a mutation is never replayed.
    retry: 0,
    timeout: 30_000,
  });

  return {
    listTenants: bind(http, endpoints.listTenants),
    getTenant: bind(http, endpoints.getTenant),
    getMetadata: bind(http, endpoints.getMetadata),
    createTenant: bind(http, endpoints.createTenant),
    deleteTenant: bind(http, endpoints.deleteTenant),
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
