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

import { readCliEnv } from "@adobe/aio-cli-lib-commerce";
import ky from "ky";

import type { KyInstance, KyRequest, Options } from "ky";

/** Supplies the headers that authenticate each Commerce Cloud Manager request. */
interface CommerceCloudManagerAuth {
  /** Called before every request, so a long follow always sends a fresh IMS user token. */
  getHeaders: () => Promise<Record<string, string>>;
}

/** Defines the parameters required to build a Commerce Cloud Manager HTTP client. */
export interface CommerceCloudManagerHttpClientParams {
  /** The authentication of the requests. */
  auth: CommerceCloudManagerAuth;

  /** Defaults to the public API of the selected aio CLI environment. */
  baseUrl?: string;

  /** Additional fetch options for every request. */
  fetchOptions?: Options;
}

const buildAuthHook =
  (auth: CommerceCloudManagerAuth) =>
  async ({ request }: { request: KyRequest }) => {
    for (const [name, value] of Object.entries(await auth.getHeaders())) {
      request.headers.set(name, value);
    }
  };

type KyHttpClient = Omit<KyInstance, "extend" | "create">;

/** A Ky-based HTTP client for the public Commerce Cloud Manager API. */
export class CommerceCloudManagerHttpClient implements KyHttpClient {
  protected readonly httpClient: Readonly<KyInstance>;

  readonly baseUrl: string;

  readonly get: KyInstance["get"];
  readonly post: KyInstance["post"];
  readonly put: KyInstance["put"];
  readonly delete: KyInstance["delete"];
  readonly patch: KyInstance["patch"];
  readonly head: KyInstance["head"];
  readonly query: KyInstance["query"];
  readonly retry: KyInstance["retry"];
  readonly stop: KyInstance["stop"];

  constructor(params: CommerceCloudManagerHttpClientParams) {
    this.baseUrl =
      params.baseUrl ??
      (readCliEnv() === "stage"
        ? "https://ccm-stage.api.commerce.adobe.com"
        : "https://ccm.api.commerce.adobe.com");

    const httpClient = ky.create({
      prefix: `${this.baseUrl}/api/v1`,
      hooks: { beforeRequest: [buildAuthHook(params.auth)] },
      redirect: "error",
      // Only a follow's reads retry, with the options core gives them; a mutation is never replayed.
      retry: 0,
      timeout: 30_000,
    });

    this.httpClient = Object.freeze(
      params.fetchOptions ? httpClient.extend(params.fetchOptions) : httpClient
    );

    this.get = this.httpClient.get.bind(this.httpClient);
    this.post = this.httpClient.post.bind(this.httpClient);
    this.put = this.httpClient.put.bind(this.httpClient);
    this.delete = this.httpClient.delete.bind(this.httpClient);
    this.patch = this.httpClient.patch.bind(this.httpClient);
    this.head = this.httpClient.head.bind(this.httpClient);
    this.query = this.httpClient.query.bind(this.httpClient);
    this.retry = this.httpClient.retry.bind(this.httpClient);
    this.stop = this.httpClient.stop;
  }
}
