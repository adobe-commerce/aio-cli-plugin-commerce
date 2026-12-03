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
import * as v from "valibot";

import type { Session } from "#lib/auth/session";
import type { Tenant } from "#lib/commerce-cloud-manager/types";
import { executeRequest } from "#lib/instance/api/request";
import { normalizeBaseUrl } from "#lib/instance/context/url";

const checkSchema = v.picklist(["graphql", "rest", "admin", "assets"]);

type Check = v.InferOutput<typeof checkSchema>;

interface Target {
  baseUrl: string;
  tenant?: Tenant;
  session: Session;
}

const defaultChecks: Check[] = ["graphql", "rest", "admin", "assets"];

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
      exitCode: EXIT_CODES.USAGE,
    });
  }

  return parsed.output;
};

const unsupported = (name: Check, reason: string) => ({
  name,
  status: "unsupported" as const,
  scope: reason,
  remediation: "Use a supported, advertised capability for this instance.",
});

const capability = (name: Check, target: Target) => {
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

const scopeFor = (name: Check, target: Target) => {
  if (name === "graphql") {
    return `GraphQL ${storefrontQuery(target)}`;
  }

  if (name === "rest") {
    return "REST store configuration";
  }

  return "Advertised admin reachability";
};

const probe = async (name: Check, target: Target) => {
  const missing = capability(name, target);

  if (missing !== null) {
    return missing;
  }

  const scope = scopeFor(name, target);

  try {
    await (name === "admin"
      ? probeAdmin(target)
      : executeRequest({
          baseUrl: target.baseUrl,
          method: name === "graphql" ? "POST" : "GET",
          graphql: name === "graphql",
          data: name === "graphql" ? storefrontQuery(target) : undefined,
          path: name === "rest" ? "store/storeConfigs" : undefined,
          session: target.session,
        }));

    return { name, status: "passed" as const, scope, remediation: "None." };
  } catch {
    return {
      name,
      status: "failed" as const,
      scope,
      remediation:
        "Verify connectivity, endpoint configuration and access permissions.",
    };
  }
};

/** Probe only supported read-only endpoints without configuration or repairs. */
export const runDoctor = async (target: Target, checks: Check[]) => ({
  checks: await Promise.all(
    checks.map(async (check) => await probe(check, target))
  ),
});
