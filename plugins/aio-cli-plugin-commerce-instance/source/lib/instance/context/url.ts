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

import { CommandError, EXIT_CODES } from "@aio-cli-plugin-commerce/core/errors";
import * as v from "valibot";

import type { Tenant } from "#lib/commerce-cloud-manager/types";

const saasDomain = "api.commerce.adobe.com";

// A region is two letters and a number, such as `na1`, so CCM's own `ccm` and `ccm-stage` hosts
// don't match. Production has no suffix.
const saasHost =
  /^(?<region>[a-z]{2}\d+)(?:-(?<environment>qa|stage|sandbox))?\.api\.commerce\.adobe\.com$/u;

const tenantPath = /^\/(?<tenantId>[\dA-Za-z-]+)$/u;
const saasUrlExample = "https://<region>.api.commerce.adobe.com/<tenant-id>";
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

/** The environment of a SaaS instance, read from its host. */
export const saasEnvironmentSchema = v.picklist([
  "prod",
  "qa",
  "stage",
  "sandbox",
]);

/**
 * Validate an instance base URL and read what it says about the instance. A host under
 * `api.commerce.adobe.com` is SaaS and must name a region and a tenant id; any other host is PaaS.
 *
 * @param value - The base URL, as the user or the saved context gives it.
 */
export const parseInstanceUrl = (value: string) => {
  const baseUrl = normalizeBaseUrl(value);
  const { hostname, pathname } = new URL(baseUrl);

  if (hostname !== saasDomain && !hostname.endsWith(`.${saasDomain}`)) {
    return {
      baseUrl,
      type: "paas" as const,
      tenantId: null,
      region: null,
      environment: null,
    };
  }

  const host = saasHost.exec(hostname)?.groups;

  if (host?.region === undefined) {
    throw new CommandError({
      code: "invalid-saas-host",
      message: `${hostname} is not a Commerce SaaS API host.`,
      hint: `Use ${saasUrlExample}, or <region>-qa, <region>-stage or <region>-sandbox in place of <region> outside production.`,
      exitCode: EXIT_CODES.USAGE,
    });
  }

  const tenantId = tenantPath.exec(pathname)?.groups?.tenantId;

  if (tenantId === undefined) {
    throw new CommandError({
      code: "invalid-saas-tenant",
      message: "A SaaS base URL ends with the tenant id and nothing after it.",
      hint: `Use ${saasUrlExample}.`,
      exitCode: EXIT_CODES.USAGE,
    });
  }

  return {
    baseUrl,
    type: "saas" as const,
    tenantId,
    region: host.region,
    environment: v.parse(saasEnvironmentSchema, host.environment ?? "prod"),
  };
};

/** Derive conventional endpoints without claiming remote capability verification. */
export const deriveEndpoints = (baseUrl: string) => ({
  rest: `${baseUrl}${parseInstanceUrl(baseUrl).type === "saas" ? "/V1" : "/rest/all/V1"}`,
  graphQL: `${baseUrl}/graphql`,
});

/** Read a service-advertised root without deriving canonical tenant identity. */
export const tenantBaseUrl = (tenant: Tenant) => {
  const base =
    tenant.serviceURLs.rest ??
    tenant.serviceURLs.graphQL?.replace(/\/graphql\/?$/u, "");

  return base === undefined ? undefined : normalizeBaseUrl(base);
};
