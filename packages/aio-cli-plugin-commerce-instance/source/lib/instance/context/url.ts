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

import {
  CommandError,
  EXIT_CODES,
} from "@aio-cli-plugin-commerce/common/errors";

import type { Tenant } from "#lib/commerce-cloud-manager/types";

const saasHost = /^(?:[a-z\d-]+\.)?api\.commerce\.adobe\.com$/iu;
const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Validate an instance root while preserving tenant prefixes and path case. */
export const normalizeBaseUrl = (value: string) => {
  let url: URL;
  let pathname = "";

  try {
    url = new URL(value);

    ({ pathname } = url);

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const decoded = decodeURIComponent(pathname);

      if (decoded === pathname) {
        break;
      }

      pathname = decoded;
    }
  } catch {
    throw new CommandError({
      code: "invalid-instance-url",
      message: "An instance must be an absolute base URL.",
      hint: "Pass --instance https://your-instance.example.com (not an ID or name).",
      exitCode: EXIT_CODES.USAGE,
    });
  }

  if (
    !["http:", "https:"].includes(url.protocol) ||
    (url.protocol === "http:" && !loopbackHosts.has(url.hostname)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    pathname.includes("%") ||
    /\/(?:graphql|rest|v1)(?:\/|$)/iu.test(pathname)
  ) {
    throw new CommandError({
      code: "invalid-instance-url",
      message:
        "The base URL must use HTTPS and exclude credentials, query, fragment and API endpoint paths.",
      hint: "Keep the installation or tenant prefix, but remove /graphql, /rest/... and /V1/... paths. HTTP is allowed only for loopback development.",
      exitCode: EXIT_CODES.USAGE,
    });
  }

  return url.href.replace(/\/+$/u, "");
};

/** Recognize public Commerce API hosts, not arbitrary lookalike domains. */
export const isSaasUrl = (baseUrl: string) =>
  saasHost.test(new URL(baseUrl).hostname);

/** Derive conventional endpoints without claiming remote capability verification. */
export const deriveEndpoints = (baseUrl: string) => ({
  rest: `${baseUrl}${isSaasUrl(baseUrl) ? "/V1" : "/rest/all/V1"}`,
  graphQL: `${baseUrl}/graphql`,
});

/** Read a service-advertised root without deriving canonical tenant identity. */
export const tenantBaseUrl = (tenant: Tenant) => {
  const base =
    tenant.serviceURLs.rest ??
    tenant.serviceURLs.graphQL?.replace(/\/graphql\/?$/u, "");

  return base === undefined ? undefined : normalizeBaseUrl(base);
};
