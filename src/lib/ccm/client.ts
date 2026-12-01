import { getCliEnv } from "@adobe/aio-lib-env";
import { null_, safeParse } from "valibot";
import type { GenericSchema } from "valibot";

import { parseResponse } from "../api/response.ts";
import { getSession } from "../auth/session.ts";
import { InstanceError } from "../cli/error.ts";
import { getOrgId } from "../context/instance.ts";
import { normalizeBaseUrl } from "../context/url.ts";
import type { CreateInput, Tenant } from "./types.ts";
import { listingSchema, metadataSchema, tenantSchema } from "./validation.ts";

export const tenantBaseUrl = (tenant: Tenant) => {
  const base =
    tenant.serviceURLs.rest ??
    tenant.serviceURLs.graphQL?.replace(/\/graphql\/?$/u, "");

  return base === undefined ? undefined : normalizeBaseUrl(base);
};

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
    } catch {
      throw new InstanceError(
        "CCM_UNREACHABLE",
        "The CCM request did not complete.",
        "Check connectivity. Do not retry a mutation until its result is reconciled."
      );
    }

    const text = await response.text();

    if (!response.ok) {
      const { body: details } = parseResponse(text, [
        session.headers.Authorization,
        session.headers.Authorization.replace(/^Bearer\s+/iu, ""),
        session.headers["x-api-key"],
      ]);

      throw new InstanceError(
        `CCM_${response.status}`,
        `CCM rejected the request (HTTP ${response.status}).`,
        response.status === 403
          ? "Verify organization permissions, manager role and enabled capabilities."
          : "Verify your aio login, selected organization and target instance.",
        response.status === 404 ? 3 : 1,
        { status: response.status, body: details }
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
