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

const checkSchema = v.picklist(["graphql", "rest", "admin"]);

type CheckName = v.InferOutput<typeof checkSchema>;

interface Target {
  baseUrl: string;
  tenant?: Tenant;
  session: Session;
}

const defaultChecks: CheckName[] = ["graphql", "rest", "admin"];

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
      hint: "Use --checks with graphql, rest or admin, separated by commas.",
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

const PROBE_TIMEOUT_MS = 15_000;

const probeOptions = {
  redirect: "error",
  retry: 0,
  timeout: PROBE_TIMEOUT_MS,
} as const;

// The Admin redirects to its login, which counts as reachable, so the redirect is not followed.
const probeAdmin = async (target: Target) => {
  await ky.head(normalizeBaseUrl(target.tenant?.serviceURLs.admin ?? ""), {
    ...probeOptions,
    redirect: "manual",
    throwHttpErrors: (status) => status >= 400,
  });
};

const storefrontQuery = (target: Target) =>
  target.tenant?.product === "COMMERCE_OPTIMIZER"
    ? "query { __typename }"
    : "query { storeConfig { store_code } }";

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

/** Why a probe failed, and what to check for that reason. */
interface Failure {
  reason: string;
  remediation: string;
}

const graphQlResultSchema = v.object({
  data: v.nullish(v.looseObject({})),
  errors: v.optional(
    v.array(v.looseObject({ message: v.optional(v.string()) }))
  ),
});

// Why a GraphQL response failed the check, if it did.
const graphQlFailure = (
  result: v.SafeParseResult<typeof graphQlResultSchema>
) => {
  const remediation = "Check the instance's GraphQL configuration.";

  if (!result.success) {
    return { reason: "The response is not a GraphQL result.", remediation };
  }

  const [first, ...others] = result.output.errors ?? [];

  if (first !== undefined) {
    return {
      reason: `The response has ${others.length === 0 ? "a GraphQL error" : `${others.length + 1} GraphQL errors, the first`} saying "${first.message ?? ""}".`,
      remediation,
    };
  }

  return result.output.data === undefined || result.output.data === null
    ? { reason: "The response has no data.", remediation }
    : undefined;
};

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

  return graphQlFailure(v.safeParse(graphQlResultSchema, body));
};

// What a probe throws. The Commerce API client uses an older ky, whose errors the type guards of
// this plugin's ky don't recognize, so an HTTP error is told by its response.
const probeErrorSchema = v.object({
  name: v.string(),
  message: v.string(),
  response: v.optional(v.instance(Response)),
});

const failureOf = ({
  name,
  message,
  response,
}: v.InferOutput<typeof probeErrorSchema>) => {
  if (response !== undefined) {
    const { status } = response;
    const reason = `The instance answered HTTP ${status}.`;

    if (status === 401 || status === 403) {
      return {
        reason,
        remediation: "Check that your aio login has access to this instance.",
      };
    }

    if (status === 404) {
      return { reason, remediation: "Check the base URL, including its path." };
    }

    return status === 429 || status >= 500
      ? { reason, remediation: "The instance had a problem. Try again later." }
      : { reason, remediation: "Check the instance's configuration." };
  }

  return name === "TimeoutError"
    ? {
        reason: `The instance didn't answer within ${PROBE_TIMEOUT_MS / 1000} seconds.`,
        remediation: "Check that the instance is reachable from this network.",
      }
    : {
        reason: `The request failed. ${message}`,
        remediation: "Check the base URL and your connection.",
      };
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

  let failure: Failure | undefined;

  try {
    if (name === "admin") {
      await probeAdmin(target);
    } else if (name === "rest") {
      await commerceClient(target).get("store/storeConfigs");
    } else {
      failure = await probeGraphQl(target);
    }
  } catch (error) {
    const parsed = v.safeParse(probeErrorSchema, error);

    failure = failureOf(
      parsed.success ? parsed.output : { name: "Error", message: String(error) }
    );
  }

  return failure === undefined
    ? ({ name, status: "passed", message: scope } satisfies Check)
    : ({
        name,
        status: "failed",
        message: `${scope}. ${failure.reason}`,
        remediation: failure.remediation,
      } satisfies Check);
};

/** Probe only supported read-only endpoints without configuration or repairs. */
export const runDoctor = async (target: Target, checks: CheckName[]) => ({
  checks: await Promise.all(
    checks.map(async (check) => await probe(check, target))
  ),
});
