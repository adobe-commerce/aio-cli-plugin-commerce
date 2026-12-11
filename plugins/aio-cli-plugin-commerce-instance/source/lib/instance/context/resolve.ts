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

import { CommandError, INSTANCE_SOURCES } from "@adobe/aio-cli-lib-commerce";
import {
  formatInstance,
  instanceContext,
} from "@adobe/aio-cli-lib-commerce/output";
import { autocomplete } from "@clack/prompts";

import { nameOrg } from "#lib/auth/session";
import {
  aliasUrl,
  instanceWord,
  nameInstance,
  readAliasNames,
} from "#lib/instance/context/aliases";
import { getInstance } from "#lib/instance/context/store";
import {
  browserUrlTenantId,
  instanceUrls,
  isTenantId,
  parseInstanceUrl,
} from "#lib/instance/context/url";
import { toInstance } from "#lib/instance/rows";

import type { Diagnostics, Input } from "@adobe/aio-cli-lib-commerce";
import type { Output } from "@adobe/aio-cli-lib-commerce/output";
import type { CommerceCloudManagerClient } from "#lib/ccm/api-client";
import type { Tenant } from "#lib/ccm/types";

/** What resolving an instance needs from the command. */
interface Resolver {
  ccm: CommerceCloudManagerClient;
  input: Input;
  /** Prints the saved instance's context. A command that prints its own leaves it out. */
  output?: Output;
  diagnostics: Diagnostics;
  /** Reads the organization aio has selected, as the command's `readSelectedOrg` does. */
  readOrg: () => Promise<string>;
  /** The words of the command as the user ran it, which the next step of a refused URL repeats. */
  command?: readonly string[];
}

/** How a command came to act on an instance, as people read it. */
export const SOURCES = {
  ...INSTANCE_SOURCES,
  selector: "named in the command",
  prompt: "picked at the prompt",
} as const;

const listCommand = ["aio", "commerce", "instance", "list"];

/**
 * The organization's instance at `baseUrl` among its Commerce Cloud Manager records, leaving out
 * deprovisioned ones.
 *
 * @param tenants - The records, as Commerce Cloud Manager lists them.
 * @param baseUrl - The instance's base URL.
 */
export const findTenantAt = (tenants: readonly Tenant[], baseUrl: string) =>
  tenants.find(
    (tenant) =>
      tenant.state !== "DEPROVISIONED" &&
      instanceUrls(tenant).baseUrl === baseUrl
  );

// The one accessible instance of the organization at `baseUrl`.
const findTenant = async (
  baseUrl: string,
  {
    ccm,
    diagnostics,
    readOrg,
  }: Pick<Resolver, "ccm" | "diagnostics" | "readOrg">
) => {
  const orgId = await readOrg();

  diagnostics.debug("Finding the instance in Commerce Cloud Manager", {
    baseUrl,
    orgId,
  });

  const { tenants } = await ccm.listTenants({ ownerId: orgId });

  const tenant = findTenantAt(tenants, baseUrl);

  if (tenant === undefined) {
    throw new CommandError({
      code: "instance-not-found",
      message: `Couldn't find instance ${baseUrl} in ${nameOrg(orgId)}.`,
      next: [{ label: "List the instances you can use", command: listCommand }],
      exit: "not-found",
    });
  }

  if (tenant.userCanAccess === false) {
    throw new CommandError({
      code: "instance-forbidden",
      message: `You don't have access to ${await nameInstance(toInstance(tenant), readOrg)}.`,
      hint: "Ask an organization administrator to give you access.",
    });
  }

  return tenant;
};

// Asks which instance to use, among the accessible ones.
const pickTenant = async ({
  ccm,
  input,
  diagnostics,
  readOrg,
}: Pick<Resolver, "ccm" | "input" | "diagnostics" | "readOrg">) => {
  input.require({ instance: undefined });

  const orgId = await readOrg();
  const { tenants } = await ccm.listTenants({ ownerId: orgId });

  // An instance without a base URL can't be named, so it can't be picked either.
  const choices = tenants.flatMap((tenant) => {
    const { baseUrl } = instanceUrls(tenant);

    return tenant.state === "DEPROVISIONED" ||
      tenant.userCanAccess === false ||
      baseUrl === null
      ? []
      : [{ tenant, baseUrl }];
  });

  if (choices.length === 0) {
    throw new CommandError({
      code: "no-selectable-instance",
      message: `Couldn't find an instance you can use in ${nameOrg(orgId)}.`,
      next: [{ label: "List the instances", command: listCommand }],
      exit: "not-found",
    });
  }

  const namesOf = await readAliasNames(readOrg);

  const options = choices.map((choice) => ({
    label: formatInstance({
      baseUrl: choice.baseUrl,
      tenantId: choice.tenant.code,
      name: choice.tenant.name,
      aliases: namesOf(choice.baseUrl),
    }),
    value: choice,
  }));

  const picked = await input.ask(
    "instance",
    async (io) =>
      await autocomplete({
        ...io,
        message: "Select a Commerce instance",
        options,
      })
  );

  diagnostics.debug("Resolved the instance", {
    baseUrl: picked.baseUrl,
    source: "prompt",
  });

  return picked;
};

// The saved instance, named on stderr, since the user didn't name it.
const readSaved = async ({ output, diagnostics, readOrg }: Resolver) => {
  const saved = await getInstance(process.cwd(), readOrg);

  if (saved !== null) {
    diagnostics.debug("Resolved the instance", {
      baseUrl: saved.baseUrl,
      source: saved.source,
    });
    output?.context(
      instanceContext({
        name: saved.type === "saas" ? saved.name : undefined,
        baseUrl: saved.baseUrl,
        source: SOURCES[saved.source],
      })
    );
  }

  return saved;
};

// The base URL and name of the organization's instance whose tenant id is `tenantId`, or `null`.
const findTenantId = async (
  tenantId: string,
  {
    ccm,
    diagnostics,
    readOrg,
  }: Pick<Resolver, "ccm" | "diagnostics" | "readOrg">
) => {
  const orgId = await readOrg();

  diagnostics.debug("Finding the tenant id in Commerce Cloud Manager", {
    tenantId,
    orgId,
  });

  const { tenants } = await ccm.listTenants({ ownerId: orgId });

  const tenant = tenants.find(
    (candidate) =>
      candidate.code === tenantId && candidate.state !== "DEPROVISIONED"
  );

  if (tenant === undefined) {
    return null;
  }

  const { baseUrl } = instanceUrls(tenant);

  return baseUrl === null ? null : { baseUrl, name: tenant.name };
};

/**
 * The instance that `selector` names: the selector itself when it is a URL, else the URL an alias
 * saved on this computer names, else the base URL of the organization's instance with that tenant
 * id. An alias wins over a tenant id of the same name. The URL is not validated here.
 *
 * @param selector - What the user passed as the instance.
 * @param resolver - The command's Commerce Cloud Manager client, diagnostics and words.
 *
 * @returns Its base URL, and for a tenant id the name of its Commerce Cloud Manager record.
 *
 * @throws {CommandError} `invalid-saas-host`, exit 2, with the base URL in `details.baseUrl`, if it
 * is the URL of an instance's Admin or of its page in Experience Cloud.
 * @throws {CommandError} `alias-org-mismatch` if it is an alias of another organization only.
 * @throws {CommandError} `invalid-instance`, exit 2, if it is neither a URL, an alias nor a tenant
 * id.
 * @throws {CommandError} `instance-not-found`, exit 3, if no instance of the organization has that
 * tenant id.
 */
export const selectorInstance = async (
  selector: string,
  resolver: Pick<Resolver, "ccm" | "diagnostics" | "readOrg" | "command">
) => {
  if (selector.includes("://")) {
    const tenantId = browserUrlTenantId(selector);

    const found =
      tenantId === null ? null : await findTenantId(tenantId, resolver);

    if (found !== null) {
      const { baseUrl } = found;

      throw new CommandError({
        code: "invalid-saas-host",
        message: `${selector} is a page of the instance, not its base URL.`,
        hint: `Its base URL is ${baseUrl}.`,
        next:
          resolver.command === undefined
            ? []
            : [
                {
                  label: "Run it with the base URL",
                  command: resolver.command.map((word) =>
                    word === selector ? baseUrl : word
                  ),
                },
              ],
        details: { baseUrl },
        exit: "usage",
      });
    }

    return { baseUrl: selector, name: undefined };
  }

  const aliased = await aliasUrl(selector, resolver);

  if (aliased !== null) {
    return { baseUrl: aliased, name: undefined };
  }

  if (!isTenantId(selector)) {
    throw new CommandError({
      code: "invalid-instance",
      message: `${selector} is not a base URL, a tenant id or an alias.`,
      hint: "Name the instance by its base URL, such as https://na1.api.commerce.adobe.com/<tenant-id>, by its tenant id, or by an alias saved on this computer.",
      next: [{ label: "List the instances", command: listCommand }],
      exit: "usage",
    });
  }

  const found = await findTenantId(selector, resolver);

  if (found === null) {
    throw new CommandError({
      code: "instance-not-found",
      message: `Couldn't find an instance with tenant id ${selector} in ${await resolver.readOrg()}.`,
      next: [{ label: "List the instances you can use", command: listCommand }],
      exit: "not-found",
    });
  }

  resolver.diagnostics.debug("Resolved the tenant id", {
    tenantId: selector,
    baseUrl: found.baseUrl,
  });

  return found;
};

// The base URL the user named, as a URL, an alias or a tenant id.
const readSelector = async (
  selector: string,
  resolver: Pick<Resolver, "ccm" | "diagnostics" | "readOrg" | "command">
) => {
  const { baseUrl } = await selectorInstance(selector, resolver);

  resolver.diagnostics.debug("Resolved the instance", {
    baseUrl,
    source: "selector",
  });

  return baseUrl;
};

// An instance with its Commerce Cloud Manager record, which only a SaaS instance has.
const withTenant = async (
  instance: { orgId: string } & ReturnType<typeof parseInstanceUrl>,
  resolver: Pick<Resolver, "ccm" | "diagnostics" | "readOrg">
) =>
  instance.type === "saas"
    ? { ...instance, tenant: await findTenant(instance.baseUrl, resolver) }
    : { ...instance, tenant: undefined };

/**
 * The instance at a base URL, which may be a PaaS instance's.
 *
 * @param baseUrl - The instance's base URL.
 * @param resolver - The command's Commerce Cloud Manager client and diagnostics.
 *
 * @returns The instance as `use` saves it, with its Commerce Cloud Manager record for SaaS.
 */
export const findInstance = async (
  baseUrl: string,
  resolver: Pick<Resolver, "ccm" | "diagnostics" | "readOrg">
) =>
  await withTenant(
    { orgId: await resolver.readOrg(), ...parseInstanceUrl(baseUrl) },
    resolver
  );

/**
 * Asks which instance of the organization to use, on a terminal.
 *
 * @param resolver - The command's Commerce Cloud Manager client, input and diagnostics.
 *
 * @throws {CommandError} `missing-input` when no prompt can run.
 */
export const askInstance = async (
  resolver: Pick<Resolver, "ccm" | "input" | "diagnostics" | "readOrg">
) => {
  const { tenant, baseUrl } = await pickTenant(resolver);

  return {
    orgId: await resolver.readOrg(),
    ...parseInstanceUrl(baseUrl),
    tenant,
  };
};

/**
 * The instance a command acts on: the one `selector` names, else the saved one, else the one the
 * user picks on a terminal. It prints nothing, so the command names the instance itself.
 *
 * @param selector - What the user passed as `<instance>`, if anything.
 * @param resolver - The command's Commerce Cloud Manager client, input, diagnostics and words.
 *
 * @returns The instance, with its Commerce Cloud Manager record for SaaS and the key in
 * {@link SOURCES} of where it came from.
 *
 * @throws {CommandError} `org-mismatch` if the saved instance belongs to another organization.
 */
export const resolveInstance = async (
  selector: string | undefined,
  resolver: Pick<
    Resolver,
    "ccm" | "input" | "diagnostics" | "readOrg" | "command"
  >
) => {
  if (selector !== undefined) {
    return {
      ...(await findInstance(await readSelector(selector, resolver), resolver)),
      source: "selector" as const,
    };
  }

  const saved = await getInstance(process.cwd(), resolver.readOrg);

  if (saved === null) {
    return { ...(await askInstance(resolver)), source: "prompt" as const };
  }

  resolver.diagnostics.debug("Resolved the instance", {
    baseUrl: saved.baseUrl,
    source: saved.source,
  });

  return { ...(await withTenant(saved, resolver)), source: saved.source };
};

/**
 * The Commerce Cloud Manager record of the instance a command acts on, resolved as
 * {@link resolveInstance} does.
 *
 * @param selector - What the user passed as `<instance>`, if anything.
 * @param resolver - The command's Commerce Cloud Manager client, input, diagnostics and words, and
 * its output when the saved instance's context should print here.
 *
 * @returns The record, the base URL it was found by and the key in {@link SOURCES} of where it
 * came from.
 *
 * @throws {CommandError} `paas-unsupported` for a PaaS instance, before any request.
 */
export const resolveTenant = async (
  selector: string | undefined,
  resolver: Resolver
) => {
  const instance =
    selector === undefined
      ? await readSaved(resolver)
      : {
          ...parseInstanceUrl(await readSelector(selector, resolver)),
          source: "selector" as const,
        };

  if (instance === null) {
    const { tenant, baseUrl } = await pickTenant(resolver);

    return { tenant, baseUrl, source: "prompt" as const };
  }

  if (instance.type === "paas") {
    throw new CommandError({
      code: "paas-unsupported",
      message: `${instance.baseUrl} is a PaaS instance, which Commerce Cloud Manager doesn't manage.`,
      next: [
        {
          label: "To check that it answers, run",
          command: [
            "aio",
            "commerce",
            "instance",
            "doctor",
            await instanceWord(instance.baseUrl, resolver.readOrg, selector),
          ],
        },
      ],
    });
  }

  return {
    tenant: await findTenant(instance.baseUrl, resolver),
    baseUrl: instance.baseUrl,
    source: instance.source,
  };
};
