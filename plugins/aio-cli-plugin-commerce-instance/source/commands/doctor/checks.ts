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

import { STATUS_CODES } from "node:http";

import { createRequestHooks } from "@adobe/aio-cli-lib-commerce";
import { AdobeCommerceHttpClient } from "@adobe/aio-commerce-lib-api";
import { getForwardedImsAuthProvider } from "@adobe/aio-commerce-lib-auth";
import ky from "ky";
import * as v from "valibot";

import { instanceUrls, parseInstanceUrl } from "#lib/instance/context/url";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { Check } from "@adobe/aio-cli-lib-commerce/output";
import type { Session } from "#lib/auth/session";
import type { Tenant } from "#lib/ccm/types";

/** The checks `doctor` runs, all of them by default. */
export const CHECKS = ["graphql", "api", "admin"] as const;

type CheckName = (typeof CHECKS)[number];

const LABELS: Record<CheckName, string> = {
  graphql: "GraphQL",
  api: "API",
  admin: "Admin",
};

interface Target {
  baseUrl: string;
  tenant?: Tenant;
  session: Session;
  diagnostics: Diagnostics;
}

// A check the instance doesn't support is skipped, with the reason as its message.
const unsupported = (name: CheckName, reason: string) =>
  ({
    name,
    label: LABELS[name],
    status: "skipped",
    message: reason,
  }) satisfies Check;

const PROBE_TIMEOUT_MS = 15_000;

const probeOptions = {
  redirect: "error",
  retry: 0,
  timeout: PROBE_TIMEOUT_MS,
} as const;

// The Admin redirects to its login, which counts as reachable, so the redirect is not followed.
const probeAdmin = async (adminUrl: string, diagnostics: Diagnostics) => {
  await ky.head(adminUrl, {
    ...probeOptions,
    hooks: createRequestHooks(diagnostics),
    redirect: "manual",
    throwHttpErrors: (status) => status >= 400,
  });
};

const storefrontQuery = (target: Target) =>
  target.tenant?.product === "COMMERCE_OPTIMIZER"
    ? "query { __typename }"
    : "query { storeConfig { store_code } }";

// The Commerce API client uses ky 1, whose hooks take other arguments than core's request hooks.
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

/** Why a probe failed, what may have caused it, and what to check for that reason. */
interface Failure {
  reason: string;
  possibleCauses?: string[];
  remediation?: string;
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
    return { reason: "not a GraphQL result", remediation };
  }

  const [first, ...others] = result.output.errors ?? [];

  if (first !== undefined) {
    return {
      reason: `${others.length === 0 ? "a GraphQL error" : `${others.length + 1} GraphQL errors, the first`} saying "${first.message ?? ""}"`,
      remediation,
    };
  }

  return result.output.data === undefined || result.output.data === null
    ? { reason: "no data in the response", remediation }
    : undefined;
};

// A PaaS instance has no GraphQL URL from Commerce Cloud Manager, so its client builds it.
const probeGraphQl = async (target: Target, graphqlUrl: string | undefined) => {
  const json = { query: storefrontQuery(target) };

  // The SaaS storefront rejects IMS tokens, so its public API is called anonymously.
  const body: unknown =
    graphqlUrl === undefined
      ? await commerceClient(target)
          .extend({ prefixUrl: target.baseUrl })
          .post("graphql", { json })
          .json()
      : await ky
          .post(graphqlUrl, {
            ...probeOptions,
            hooks: createRequestHooks(target.diagnostics),
            json,
          })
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
    const reason = `${status} ${STATUS_CODES[status] ?? ""}`.trim();

    // Some probes send the aio login and some don't, so a refusal can't name its cause.
    if (status === 401 || status === 403) {
      return {
        reason,
        possibleCauses: [
          "Does your aio login have access to this instance?",
          "Does the instance accept requests from this network?",
        ],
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
        reason: `no answer within ${PROBE_TIMEOUT_MS / 1000} seconds`,
        remediation: "Check that the instance is reachable from this network.",
      }
    : {
        reason: `the request failed, ${message}`,
        remediation: "Check the base URL and your connection.",
      };
};

// Runs a probe and reports it as the check `name`, passed with how fast it answered or failed with
// the reason.
const checked = async (
  name: CheckName,
  answer: "answered" | "reachable",
  request: () => Promise<Failure | undefined>
) => {
  const started = performance.now();
  let failure: Failure | undefined;

  try {
    failure = await request();
  } catch (error) {
    const parsed = v.safeParse(probeErrorSchema, error);

    failure = failureOf(
      parsed.success ? parsed.output : { name: "Error", message: String(error) }
    );
  }

  const durationMs = Math.round(performance.now() - started);
  const label = LABELS[name];

  return failure === undefined
    ? ({
        name,
        label,
        status: "passed",
        message: `${answer} in ${durationMs} ms`,
        durationMs,
      } satisfies Check)
    : ({
        name,
        label,
        status: "failed",
        message: failure.reason,
        possibleCauses: failure.possibleCauses,
        remediation: failure.remediation,
        durationMs,
      } satisfies Check);
};

const probe = async (name: CheckName, target: Target) => {
  const { tenant } = target;

  if (name === "graphql") {
    const graphqlUrl =
      tenant === undefined ? undefined : instanceUrls(tenant).graphqlUrl;

    if (graphqlUrl === null) {
      return unsupported(name, "the instance has no GraphQL URL");
    }

    target.diagnostics.debug("Checking GraphQL", {
      baseUrl: target.baseUrl,
      graphqlUrl: graphqlUrl ?? null,
    });

    return await checked(
      name,
      "answered",
      async () => await probeGraphQl(target, graphqlUrl)
    );
  }

  if (
    tenant !== undefined &&
    tenant.product !== "COMMERCE_AS_A_CLOUD_SERVICE"
  ) {
    return unsupported(
      name,
      "only Adobe Commerce as a Cloud Service instances have it"
    );
  }

  if (name === "api") {
    target.diagnostics.debug("Checking the API", { baseUrl: target.baseUrl });

    return await checked(name, "answered", async () => {
      await commerceClient(target).get("store/storeConfigs");
    });
  }

  const adminUrl = tenant === undefined ? null : instanceUrls(tenant).adminUrl;

  if (adminUrl === null) {
    return unsupported(name, "the instance has no Admin URL");
  }

  target.diagnostics.debug("Checking the Admin", { url: adminUrl });

  return await checked(name, "reachable", async () => {
    await probeAdmin(adminUrl, target.diagnostics);
  });
};

/** Probe only supported read-only endpoints without configuration or repairs. */
export const runDoctor = async (target: Target, checks: CheckName[]) => ({
  checks: await Promise.all(
    checks.map(async (check) => await probe(check, target))
  ),
});
