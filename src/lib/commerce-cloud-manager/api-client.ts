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
