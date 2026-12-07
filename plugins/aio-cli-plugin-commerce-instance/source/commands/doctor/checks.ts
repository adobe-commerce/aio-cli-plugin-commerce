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

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import type { Check } from "@adobe/aio-cli-lib-commerce/output";
import { AdobeCommerceHttpClient } from "@adobe/aio-commerce-lib-api";
import { getForwardedImsAuthProvider } from "@adobe/aio-commerce-lib-auth";
import ky from "ky";
import * as v from "valibot";

import type { Session } from "#lib/auth/session";
import type { Tenant } from "#lib/commerce-cloud-manager/types";
import { normalizeBaseUrl, parseInstanceUrl } from "#lib/instance/context/url";

const checkSchema = v.picklist(["graphql", "rest", "admin", "assets"]);

type CheckName = v.InferOutput<typeof checkSchema>;

interface Target {
  baseUrl: string;
  tenant?: Tenant;
  session: Session;
}

const defaultChecks: CheckName[] = ["graphql", "rest", "admin", "assets"];

/** Validate the requested read-only diagnostic capabilities. */
export const parseChecks = (value?: string) => {
  if (value === undefined) {
    return defaultChecks;
  }

  const checks = value.split(",").map((item) => item.trim().toLowerCase());
  const parsed = v.safeParse(v.array(checkSchema), checks);

  if (!parsed.success || new Set(checks).size !== checks.length) {
    throw new CommandError({
      code: "invalid-checks",
      message: "Invalid or duplicate doctor checks.",
      hint: "Use --checks graphql,rest,admin,assets.",
      exit: "usage",
    });
  }

  return parsed.output;
};

// A check the instance doesn't support is skipped, with the reason as its message.
const unsupported = (name: CheckName, reason: string) =>
  ({ name, status: "skipped", message: reason }) satisfies Check;

const capability = (name: CheckName, target: Target) => {
  const { tenant } = target;

  if (name === "assets") {
    return unsupported(
      name,
      "No supported public assets health API is available."
    );
  }

  if (name === "admin" && (tenant?.serviceURLs.admin ?? "") === "") {
    return unsupported(name, "No admin endpoint is advertised.");
  }

  if (
    tenant?.product === "COMMERCE_OPTIMIZER" &&
    (name === "rest" || name === "admin")
  ) {
    return unsupported(name, "This product does not expose this capability.");
  }

  if (
    tenant !== undefined &&
    name === "rest" &&
    (tenant.serviceURLs.rest ?? "") === ""
  ) {
    return unsupported(name, "No REST endpoint is advertised.");
  }

  if (
    tenant !== undefined &&
    name === "graphql" &&
    tenant.serviceURLs.graphQL !== `${target.baseUrl}/graphql`
  ) {
    return unsupported(name, "A matching GraphQL endpoint is not advertised.");
  }

  return null;
};

const probeAdmin = async (target: Target) => {
  const url = normalizeBaseUrl(target.tenant?.serviceURLs.admin ?? "");

  const response = await fetch(url, {
    method: "HEAD",
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });

  if (response.status < 200 || response.status >= 400) {
    throw new Error("Admin probe failed");
  }
};

const storefrontQuery = (target: Target) =>
  target.tenant?.product === "COMMERCE_OPTIMIZER"
    ? "query { __typename }"
    : "query { storeConfig { store_code } }";

const probeOptions = { redirect: "error", retry: 0, timeout: 15_000 } as const;

const commerceClient = (target: Target) => {
  const { baseUrl, type } = parseInstanceUrl(target.baseUrl);

  const auth = getForwardedImsAuthProvider({
    from: "getter",
    getHeaders: target.session.getHeaders,
  });

  return new AdobeCommerceHttpClient(
    type === "saas"
      ? {
          auth,
          config: { flavor: "saas", baseUrl },
          fetchOptions: probeOptions,
        }
      : {
          auth,
          config: { flavor: "paas", baseUrl },
          fetchOptions: probeOptions,
        }
  );
};

const graphQlResultSchema = v.object({
  data: v.looseObject({}),
  errors: v.optional(v.pipe(v.array(v.unknown()), v.empty())),
});

const probeGraphQl = async (target: Target) => {
  const { baseUrl, type } = parseInstanceUrl(target.baseUrl);
  const json = { query: storefrontQuery(target) };

  // The SaaS storefront rejects IMS tokens, so its public API is called anonymously.
  const body: unknown =
    type === "saas"
      ? await ky.post(`${baseUrl}/graphql`, { ...probeOptions, json }).json()
      : await commerceClient(target)
          .extend({ prefixUrl: baseUrl })
          .post("graphql", { json })
          .json();

  if (!v.is(graphQlResultSchema, body)) {
    throw new Error("GraphQL probe failed");
  }
};

const scopeFor = (name: CheckName, target: Target) => {
  if (name === "graphql") {
    return `GraphQL ${storefrontQuery(target)}`;
  }

  if (name === "rest") {
    return "REST store configuration";
  }

  return "Advertised admin reachability";
};

const probe = async (name: CheckName, target: Target) => {
  const missing = capability(name, target);

  if (missing !== null) {
    return missing;
  }

  const scope = scopeFor(name, target);

  try {
    if (name === "admin") {
      await probeAdmin(target);
    } else if (name === "rest") {
      await commerceClient(target).get("store/storeConfigs");
    } else {
      await probeGraphQl(target);
    }

    return { name, status: "passed", message: scope } satisfies Check;
  } catch {
    return {
      name,
      status: "failed",
      message: scope,
      remediation:
        "Check the connection, the endpoint configuration and your access.",
    } satisfies Check;
  }
};

/** Probe only supported read-only endpoints without configuration or repairs. */
export const runDoctor = async (target: Target, checks: CheckName[]) => ({
  checks: await Promise.all(
    checks.map(async (check) => await probe(check, target))
  ),
});
