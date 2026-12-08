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

import { CommandError, readCliEnv } from "@adobe/aio-cli-lib-commerce";

import type { Tenant } from "#lib/ccm/types";

const saasDomain = "api.commerce.adobe.com";

// CCM names each host after a cell code, which is free text, such as `na1` or `eu1-production`.
const saasHost = /^[\da-z-]+\.api\.commerce\.adobe\.com$/u;

// CCM's own API hosts have the same shape as an instance's.
const ccmHosts = new Set([
  "ccm.api.commerce.adobe.com",
  "ccm-stage.api.commerce.adobe.com",
]);

// The Admin of an instance, at the same cell code and tenant id as its base URL.
const adminHost = /^[\da-z-]+\.admin\.commerce\.adobe\.com$/u;
const adminPath = /^\/(?<tenantId>[\dA-Za-z-]+)(?:\/|$)/u;

// The pages of an instance in Experience Cloud, such as its Admin or its Optimizer Studio.
const experienceHash = /^#\/@[^/]+\/in:(?<tenantId>[\dA-Za-z-]+)(?:\/|$)/u;

const saasUrlExample = "https://na1.api.commerce.adobe.com/<tenant-id>";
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
      hint: "Use the full base URL, such as https://your-instance.example.com.",
      exit: "usage",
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
      exit: "usage",
    });
  }

  return url.href.replace(/\/+$/u, "");
};

/**
 * Whether `value` can be a tenant id: the path of a SaaS base URL, which is the instance's code in
 * Commerce Cloud Manager.
 */
export const isTenantId = (value: string) => /^[\dA-Za-z-]+$/u.test(value);

/**
 * Validate an instance base URL and read what it says about the instance. A host under
 * `api.commerce.adobe.com` is SaaS and must be a single name in front of it, with a tenant id as
 * the path. An Admin host is refused like a wrong SaaS host. Any other host is PaaS, and a PaaS
 * result has no tenant id.
 *
 * @param value - The base URL, as the user or the saved context gives it.
 */
export const parseInstanceUrl = (value: string) => {
  const baseUrl = normalizeBaseUrl(value);
  const { hostname, pathname } = new URL(baseUrl);

  if (
    hostname !== saasDomain &&
    !hostname.endsWith(`.${saasDomain}`) &&
    !adminHost.test(hostname)
  ) {
    return { baseUrl, type: "paas" as const };
  }

  if (!saasHost.test(hostname) || ccmHosts.has(hostname)) {
    throw new CommandError({
      code: "invalid-saas-host",
      message: `${hostname} is not a Commerce SaaS API host.`,
      hint: `A SaaS base URL looks like ${saasUrlExample}.`,
      next: [
        {
          label: "List the instances and their base URLs",
          command: ["aio", "commerce", "instance", "list"],
        },
      ],
      exit: "usage",
    });
  }

  const tenantId = pathname.slice(1);

  if (!isTenantId(tenantId)) {
    throw new CommandError({
      code: "invalid-saas-tenant",
      message: "A SaaS base URL ends with the tenant id and nothing after it.",
      hint: `Use ${saasUrlExample}.`,
      exit: "usage",
    });
  }

  return { baseUrl, type: "saas" as const, tenantId };
};

/** The Experience Cloud host of the aio CLI's environment. */
export const getExperienceHost = () =>
  readCliEnv() === "stage"
    ? "experience-stage.adobe.com"
    : "experience.adobe.com";

/**
 * The tenant id in a URL that opens an instance in a browser: its Admin, or its page in Experience
 * Cloud.
 *
 * @param value - A URL the user gave as the instance.
 *
 * @returns The tenant id, or `null` for any other URL.
 */
export const browserUrlTenantId = (value: string) => {
  const url = URL.parse(value);

  if (url !== null && adminHost.test(url.hostname)) {
    return adminPath.exec(url.pathname)?.groups?.tenantId ?? null;
  }

  if (url?.hostname === getExperienceHost()) {
    return experienceHash.exec(url.hash)?.groups?.tenantId ?? null;
  }

  return null;
};

/**
 * The Optimizer Studio link of a ready Adobe Commerce Optimizer or catalog instance, as Commerce
 * Cloud Manager sends it, else built the way it builds it.
 *
 * @param tenant - The instance's Commerce Cloud Manager record.
 */
const getStudioUrl = (tenant: Tenant) =>
  tenant.serviceURLs.commerceOptimizerStudio ??
  `https://${getExperienceHost()}/#/@${encodeURIComponent(tenant.ownerId)}/in:${encodeURIComponent(tenant.code)}/commerce-optimizer-studio`;

/**
 * The URLs of an instance: the ones Commerce Cloud Manager sends once the instance is ready, else
 * the ones it will send, built from the cell code as it builds them. A URL is `null` when the
 * instance has neither. The Admin of an Adobe Commerce Optimizer or catalog instance is its
 * Optimizer Studio once it is ready, and its API URL is its catalog. The Experience URL opens the
 * Admin of an Adobe Commerce as a Cloud Service instance in Experience Cloud, once it is ready;
 * other products have none.
 *
 * @param tenant - The instance's Commerce Cloud Manager record.
 */
export const instanceUrls = (tenant: Tenant) => {
  const sent = tenant.serviceURLs;
  const { cellCode, code } = tenant;

  const cellUrl = (host: string) =>
    cellCode === null || cellCode === undefined
      ? null
      : `https://${cellCode}.${host}/${code}`;

  // Every product has a GraphQL URL, which is the base URL followed by /graphql.
  const baseUrl =
    sent.graphQL?.replace(/\/graphql$/u, "") ?? cellUrl(saasDomain);

  const graphqlUrl =
    sent.graphQL ?? (baseUrl === null ? null : `${baseUrl}/graphql`);

  if (tenant.product === "COMMERCE_AS_A_CLOUD_SERVICE") {
    return {
      baseUrl,
      adminUrl:
        tenant.state === "READY"
          ? (sent.admin ?? cellUrl("admin.commerce.adobe.com"))
          : null,
      experienceUrl:
        tenant.state === "READY"
          ? `https://${getExperienceHost()}/#/@${encodeURIComponent(tenant.ownerId)}/in:${encodeURIComponent(code)}/commerce/cloud-service/admin/admin/dashboard/`
          : null,
      graphqlUrl,
      apiUrl: sent.rest ?? baseUrl,
    };
  }

  return {
    baseUrl,
    adminUrl:
      baseUrl === null || tenant.state !== "READY"
        ? null
        : getStudioUrl(tenant),
    experienceUrl: null,
    graphqlUrl,
    apiUrl: sent.catalog ?? (baseUrl === null ? null : `${baseUrl}/v1/catalog`),
  };
};

/**
 * The page `open` opens for a ready instance: the Experience URL of its Commerce Admin, or the
 * Optimizer Studio of an Adobe Commerce Optimizer or catalog instance.
 *
 * @param tenant - The instance's Commerce Cloud Manager record.
 */
export const adminDestination = (tenant: Tenant) =>
  instanceUrls(tenant).experienceUrl ?? getStudioUrl(tenant);
