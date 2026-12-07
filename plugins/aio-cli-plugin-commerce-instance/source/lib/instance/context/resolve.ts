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
import type { Input } from "@adobe/aio-cli-lib-commerce";
import type { Output } from "@adobe/aio-cli-lib-commerce/output";
import { autocomplete } from "@clack/prompts";

import { getOrgId } from "#lib/auth/session";
import type { Session } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import type { CommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import type { Tenant } from "#lib/commerce-cloud-manager/types";
import { getInstance } from "#lib/instance/context/store";
import {
  normalizeBaseUrl,
  parseInstanceUrl,
  tenantBaseUrl,
} from "#lib/instance/context/url";

/** What resolving an instance needs from the command. */
interface Resolver {
  session: Session;
  input: Input;
  output: Output;
}

/** How a command came to act on an instance, as people read it. */
export const SOURCES = {
  selector: "named in the command",
  local: "bound in .aio",
  global: "saved default",
  prompt: "picked at the prompt",
} as const;

const isBaseUrl = (selector: string) => selector.includes("://");

const listCommand = ["aio", "commerce", "instance", "list"];

// The one accessible instance of the organization that `selector` names: by base URL, else by
// name, tenant id or instance id.
const findTenant = async (
  client: CommerceCloudManagerClient,
  selector: string
) => {
  const orgId = getOrgId();
  const { tenants } = await client.listTenants({ ownerId: orgId });
  const baseUrl = isBaseUrl(selector) ? normalizeBaseUrl(selector) : undefined;

  const [tenant, ...others] = tenants.filter((candidate) =>
    baseUrl === undefined
      ? [candidate.name, candidate.code, candidate.tenantId].includes(selector)
      : tenantBaseUrl(candidate) === baseUrl
  );

  if (tenant === undefined || tenant.state === "DEPROVISIONED") {
    throw new CommandError({
      code: "instance-not-found",
      message: `Couldn't find instance ${selector} in ${orgId}.`,
      next: [{ label: "List the instances you can use", command: listCommand }],
      exit: "not-found",
    });
  }

  if (others.length > 0) {
    throw new CommandError({
      code: "ambiguous-instance",
      message: `Several instances in ${orgId} match ${selector}.`,
      hint: "Name the instance by its instance id instead.",
      rows: [tenant, ...others].map((match) => [match.name, match.tenantId]),
    });
  }

  if (tenant.userCanAccess === false) {
    throw new CommandError({
      code: "instance-forbidden",
      message: `You don't have access to ${tenant.name}.`,
      hint: "Ask an organization administrator to give you access.",
    });
  }

  return tenant;
};

// Asks which instance to use, among the accessible ones that have a base URL.
const pickTenant = async (client: CommerceCloudManagerClient, input: Input) => {
  input.require({ instance: undefined });

  const { tenants } = await client.listTenants({ ownerId: getOrgId() });

  const choices = tenants.filter(
    (tenant) =>
      tenant.state !== "DEPROVISIONED" &&
      tenant.userCanAccess !== false &&
      tenantBaseUrl(tenant) !== undefined
  );

  if (choices.length === 0) {
    throw new CommandError({
      code: "no-selectable-instance",
      message: "No instance you can use has a base URL yet.",
      next: [{ label: "List the instances", command: listCommand }],
      exit: "not-found",
    });
  }

  return await input.ask(
    "instance",
    async (io) =>
      await autocomplete({
        ...io,
        message: "Select a Commerce instance",
        options: choices.map((tenant) => ({
          label: `${tenant.name} (${tenant.code})`,
          value: tenant,
        })),
      })
  );
};

// The instance of a Commerce Cloud Manager record, which needs a base URL to be used by one.
const instanceOf = (tenant: Tenant) => {
  const baseUrl = tenantBaseUrl(tenant);

  if (baseUrl === undefined) {
    throw new CommandError({
      code: "instance-not-ready",
      message: `${tenant.name} has no base URL yet.`,
      next: [
        {
          label: "Follow it until it is ready",
          command: [
            "aio",
            "commerce",
            "instance",
            "get",
            tenant.tenantId,
            "--follow",
          ],
        },
      ],
    });
  }

  return { orgId: getOrgId(), ...parseInstanceUrl(baseUrl), tenant };
};

// The saved instance, named on stderr, since the user didn't name it.
const readSaved = (output: Output) => {
  const saved = getInstance(process.cwd());

  if (saved !== null) {
    output.context([
      ["Instance", `${saved.baseUrl} (${SOURCES[saved.source]})`],
    ]);
  }

  return saved;
};

// An instance with its Commerce Cloud Manager record, which only a SaaS instance has.
const withTenant = async <I extends { baseUrl: string; type: "saas" | "paas" }>(
  client: CommerceCloudManagerClient,
  instance: I
) => ({
  ...instance,
  tenant:
    instance.type === "saas"
      ? await findTenant(client, instance.baseUrl)
      : undefined,
});

/**
 * The instance `selector` names: by its base URL, which may be a PaaS instance, else by the name,
 * tenant id or instance id of a SaaS instance of the organization.
 *
 * @param selector - What the user passed as `<instance>`.
 * @param resolver - The command's session.
 *
 * @returns The instance as `use` saves it, with its Commerce Cloud Manager record for SaaS.
 */
export const selectInstance = async (
  selector: string,
  { session }: Pick<Resolver, "session">
) => {
  const client = createCommerceCloudManagerClient({ auth: session });

  return isBaseUrl(selector)
    ? await withTenant(client, {
        orgId: getOrgId(),
        ...parseInstanceUrl(selector),
      })
    : instanceOf(await findTenant(client, selector));
};

/**
 * Asks which instance of the organization to use, on a terminal.
 *
 * @param resolver - The command's session and input.
 *
 * @throws {CommandError} `missing-input` when no prompt can run.
 */
export const askInstance = async ({
  session,
  input,
}: Pick<Resolver, "session" | "input">) =>
  instanceOf(
    await pickTenant(createCommerceCloudManagerClient({ auth: session }), input)
  );

/**
 * The instance a command acts on: the one `selector` names, else the saved one, which it names on
 * stderr, else the one the user picks on a terminal.
 *
 * @param selector - What the user passed as `<instance>`, if anything.
 * @param resolver - The command's session, input and output.
 *
 * @throws {CommandError} `org-mismatch` if the saved instance belongs to another organization.
 */
export const resolveInstance = async (
  selector: string | undefined,
  resolver: Resolver
) => {
  if (selector !== undefined) {
    return await selectInstance(selector, resolver);
  }

  const saved = readSaved(resolver.output);

  return saved === null
    ? await askInstance(resolver)
    : await withTenant(
        createCommerceCloudManagerClient({ auth: resolver.session }),
        saved
      );
};

/**
 * The Commerce Cloud Manager record of the instance a command acts on, resolved as
 * {@link resolveInstance} does. A pending instance has no base URL yet, so only its name, tenant
 * id or instance id names it.
 *
 * @param selector - What the user passed as `<instance>`, if anything.
 * @param resolver - The command's session, input and output.
 *
 * @returns The record and the key in {@link SOURCES} of where it came from.
 *
 * @throws {CommandError} `paas-unsupported` for a PaaS instance, before any request.
 */
export const resolveTenant = async (
  selector: string | undefined,
  resolver: Resolver
) => {
  const client = createCommerceCloudManagerClient({ auth: resolver.session });

  if (selector !== undefined && !isBaseUrl(selector)) {
    return {
      tenant: await findTenant(client, selector),
      source: "selector" as const,
    };
  }

  const instance =
    selector === undefined
      ? readSaved(resolver.output)
      : { ...parseInstanceUrl(selector), source: "selector" as const };

  if (instance === null) {
    return {
      tenant: await pickTenant(client, resolver.input),
      source: "prompt" as const,
    };
  }

  if (instance.type === "paas") {
    throw new CommandError({
      code: "paas-unsupported",
      message: `${instance.baseUrl} is a PaaS instance, which Commerce Cloud Manager doesn't manage.`,
      next: [
        {
          label: "Check it",
          command: ["aio", "commerce", "instance", "doctor", instance.baseUrl],
        },
      ],
    });
  }

  return {
    tenant: await findTenant(client, instance.baseUrl),
    source: instance.source,
  };
};
