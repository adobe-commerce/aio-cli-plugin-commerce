import { getCliEnv } from "@adobe/aio-lib-env";
import { null_, object, optional, safeParse, string } from "valibot";
import type { GenericSchema } from "valibot";

import { parseResponse } from "#source/lib/api/response";
import { getSession } from "#source/lib/auth/session";
import type { CreateInput, Tenant } from "#source/lib/ccm/types";
import {
  listingSchema,
  metadataSchema,
  tenantSchema,
} from "#source/lib/ccm/validation";
import { InstanceError } from "#source/lib/cli/error";
import { getOrgId } from "#source/lib/context/instance";
import { normalizeBaseUrl } from "#source/lib/context/url";

/** Read a service-advertised root without deriving canonical tenant identity. */
export const tenantBaseUrl = (tenant: Tenant) => {
  const base =
    tenant.serviceURLs.rest ??
    tenant.serviceURLs.graphQL?.replace(/\/graphql\/?$/u, "");

  return base === undefined ? undefined : normalizeBaseUrl(base);
};

/** Owner-scoped public CCM transport with no automatic mutation retries. */
export class CcmClient {
  private readonly baseUrl =
    getCliEnv() === "stage"
      ? "https://ccm-stage.api.commerce.adobe.com"
      : "https://ccm.api.commerce.adobe.com";

  private async request<TSchema extends GenericSchema>(
    schema: TSchema,
    path: string,
    method = "GET",
    body?: CreateInput,
    signal?: AbortSignal
  ) {
    const session = await getSession();

    let response: Response;
    let text: string;

    try {
      response = await fetch(`${this.baseUrl}/api/v1/${path}`, {
        method,
        headers: { ...session.headers, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.any(
          [AbortSignal.timeout(30_000), signal].filter(
            (entry): entry is AbortSignal => entry !== undefined
          )
        ),
      });

      text = await response.text();
    } catch {
      throw new InstanceError(
        "CCM_UNREACHABLE",
        "The CCM request did not complete.",
        "Check connectivity. Do not retry a mutation until its result is reconciled.",
        1,
        undefined,
        { retryable: method === "GET" }
      );
    }

    if (!response.ok) {
      const { body: details } = parseResponse(text, [
        session.headers.Authorization,
        session.headers.Authorization.replace(/^Bearer\s+/iu, ""),
        session.headers["x-api-key"],
      ]);

      const service = safeParse(
        object({
          code: optional(string()),
          hint: optional(string()),
        }),
        details
      );

      const code = service.success ? service.output.code : undefined;
      const hint = service.success ? service.output.hint : undefined;
      const retryAfter = response.headers.get("retry-after");

      let retryAfterMs: number | undefined;

      if (retryAfter !== null) {
        retryAfterMs = Number.isFinite(Number(retryAfter))
          ? Number(retryAfter) * 1000
          : Date.parse(retryAfter) - Date.now();
      }

      throw new InstanceError(
        code ?? `CCM_${response.status}`,
        `CCM rejected the request (HTTP ${response.status}).`,
        hint ??
          (response.status === 403
            ? "Verify organization permissions, manager role and enabled capabilities."
            : "Verify your aio login, selected organization and target instance."),
        response.status === 404 ? 3 : 1,
        { status: response.status, body: details },
        {
          serviceCode: code !== undefined,
          status: response.status,
          retryable:
            method === "GET" &&
            (response.status === 429 || response.status >= 500),
          retryAfterMs:
            retryAfterMs !== undefined && Number.isFinite(retryAfterMs)
              ? Math.max(0, retryAfterMs)
              : undefined,
        }
      );
    }

    let value: unknown;

    try {
      value = text === "" ? null : JSON.parse(text);
    } catch {
      throw new InstanceError(
        "INVALID_CCM_RESPONSE",
        "CCM did not return valid JSON.",
        "Retry the read operation or contact Commerce support."
      );
    }

    const parsed = safeParse(schema, value);

    if (!parsed.success) {
      throw new InstanceError(
        "INVALID_CCM_RESPONSE",
        "CCM returned an unexpected response.",
        "Retry the read operation or contact Commerce support."
      );
    }

    return parsed.output;
  }

  async list(filters: { product?: string; state?: string } = {}) {
    const query = new URLSearchParams();

    if (filters.product !== undefined) {
      query.set("product", filters.product);
    }

    if (filters.state !== undefined) {
      query.set("state", filters.state);
    }

    const path = `tenants/owner/${encodeURIComponent(getOrgId())}?${query.toString()}`;

    const result = await this.request(listingSchema, path);

    if (result.tenants.some((tenant) => tenant.ownerId !== getOrgId())) {
      throw new InstanceError(
        "CCM_ORG_MISMATCH",
        "CCM returned resources for another organization.",
        "Verify your aio login and Console organization."
      );
    }

    return result;
  }

  async get(tenantId: string, signal?: AbortSignal) {
    const result = await this.request(
      tenantSchema,
      `tenants/${encodeURIComponent(tenantId)}/owner/${encodeURIComponent(getOrgId())}`,
      "GET",
      undefined,
      signal
    );

    if (result.ownerId !== getOrgId() || result.tenantId !== tenantId) {
      throw new InstanceError(
        "CCM_TARGET_MISMATCH",
        "CCM returned a different instance or organization.",
        "Verify your aio login and selected instance."
      );
    }

    return result;
  }

  async metadata() {
    return await this.request(metadataSchema, "metadata");
  }

  async create(input: CreateInput) {
    const result = await this.request(
      tenantSchema,
      `tenants/owner/${encodeURIComponent(getOrgId())}`,
      "POST",
      input
    );

    if (result.ownerId !== getOrgId()) {
      throw new InstanceError(
        "CCM_ORG_MISMATCH",
        "CCM returned a created resource for another organization.",
        "Reconcile the submitted creation before retrying."
      );
    }

    return result;
  }

  async delete(tenantId: string) {
    await this.request(
      null_(),
      `tenants/${encodeURIComponent(tenantId)}`,
      "DELETE"
    );
  }

  async find(baseUrl: string) {
    const { tenants } = await this.list();

    const matches = tenants.filter(
      (tenant) => tenantBaseUrl(tenant) === baseUrl
    );

    const [tenant] = matches;

    if (matches.length !== 1 || !tenant) {
      throw new InstanceError(
        matches.length ? "AMBIGUOUS_INSTANCE" : "INSTANCE_NOT_FOUND",
        "The base URL does not identify exactly one current-org CCM instance.",
        "Use instance list to find an authorized SaaS base URL. CCM does not manage PaaS instances.",
        matches.length ? 1 : 3
      );
    }

    if (tenant.userCanAccess === false) {
      throw new InstanceError(
        "INSTANCE_FORBIDDEN",
        "You do not have access to the selected instance.",
        "Ask an organization administrator to assign access."
      );
    }

    if (tenant.state === "DEPROVISIONED") {
      throw new InstanceError(
        "INSTANCE_NOT_FOUND",
        "The selected instance has been deprovisioned.",
        "Select an existing instance with aio commerce instance use.",
        3
      );
    }

    return tenant;
  }
}
