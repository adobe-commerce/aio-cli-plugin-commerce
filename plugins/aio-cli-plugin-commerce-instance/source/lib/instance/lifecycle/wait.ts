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

import { instanceUrls } from "#lib/instance/context/url";

import type { FollowOperation } from "@adobe/aio-cli-lib-commerce";
import type { Options } from "ky";
import type { CommerceCloudManagerClient } from "#lib/ccm/api-client";
import type { Tenant } from "#lib/ccm/types";

/** What the command waits for: a creation, a deletion, or any end state. */
type Operation = "create" | "delete" | "status";

const POLL_INTERVAL_MS = 5000;

const ACTIVITIES = {
  create: "creating",
  delete: "deleting",
  status: "following",
} as const;

/**
 * The next step that follows an instance until it is ready or gone: `info --follow` by `word`,
 * else by its base URL, or `list` for an instance without one, which no command can name.
 *
 * @param tenant - The instance as CCM returned it.
 * @param until - The state the step waits for.
 * @param tone - `fix` for an error's recovery, worded as an order, or `option` for a suggestion.
 * @param word - The word that names the instance, such as its alias, from `instanceWord`.
 */
export const followStep = (
  tenant: Tenant,
  until: "ready" | "gone",
  tone: "fix" | "option",
  word?: string
) => {
  const { baseUrl } = instanceUrls(tenant);

  if (baseUrl === null) {
    return {
      label:
        tone === "fix"
          ? "See its state in the instance list"
          : "To see its state in the instance list, run",
      command: ["aio", "commerce", "instance", "list"],
    };
  }

  return {
    label:
      tone === "fix"
        ? `Follow it until it is ${until}`
        : `To follow it until it is ${until}, run`,
    command: [
      "aio",
      "commerce",
      "instance",
      "info",
      word ?? baseUrl,
      "--follow",
    ],
  };
};

// Whether the operation reached its end in this state.
const isComplete = (operation: Operation, state: string) =>
  operation === "delete"
    ? state === "DEPROVISIONED"
    : state === "READY" ||
      (operation === "status" && state === "DEPROVISIONED");

const failed = (instance: Tenant) =>
  new CommandError({
    code: "operation-failed",
    message: `The operation on ${instance.name} failed.`,
    hint: "Check this instance before you try again.",
    rows: [
      ["Instance", instance.name],
      ["ID", instance.tenantId],
      ["State", instance.state],
    ],
    details: {
      instance: {
        id: instance.tenantId,
        tenantId: instance.code,
        name: instance.name,
        state: instance.state,
      },
    },
  });

/**
 * Reads an instance whose deletion CCM accepted. CCM answers 404 once it finished deleting it,
 * which reads as `DEPROVISIONED`.
 *
 * @param client - The CCM client.
 * @param tenant - The instance as it was before the deletion.
 * @param options - The options of the ky request.
 */
export const readDeletedTenant = async (
  client: CommerceCloudManagerClient,
  tenant: Tenant,
  options?: Options
) => {
  try {
    return await client.getTenant(
      { ownerId: tenant.ownerId, tenantId: tenant.tenantId },
      options
    );
  } catch (error) {
    if (error instanceof CommandError && error.code === "ccm-not-found") {
      return { ...tenant, state: "DEPROVISIONED" };
    }

    throw error;
  }
};

/**
 * The follow of an instance's CCM operation: it reads the instance until the operation ends, and
 * fails when the instance reaches `ERROR`. Only a deletion counts a 404 as the end.
 *
 * @param client - The CCM client.
 * @param initial - The instance as the command last read it.
 * @param options - What the command waits for, and the word its resume step names the instance
 * by, as {@link followStep} takes it.
 */
export const followTenant = (
  client: CommerceCloudManagerClient,
  initial: Tenant,
  { operation, word }: { operation: Operation; word?: string }
) => {
  const operationFollow: FollowOperation<Tenant> = {
    id: initial.tenantId,
    initial,
    activity: `${ACTIVITIES[operation]} ${initial.name}`,
    describe: (tenant) => [
      `${tenant.name} (${tenant.tenantId}) is ${tenant.state}.`,
    ],
    resume: followStep(
      initial,
      operation === "delete" ? "gone" : "ready",
      "option",
      word
    ).command,
    intervalMs: POLL_INTERVAL_MS,
    read: async (readOptions) =>
      operation === "delete"
        ? await readDeletedTenant(client, initial, readOptions)
        : await client.getTenant(
            { ownerId: initial.ownerId, tenantId: initial.tenantId },
            readOptions
          ),
    isDone: (tenant) => {
      if (tenant.state === "ERROR") {
        throw failed(tenant);
      }

      return isComplete(operation, tenant.state);
    },
  };

  return operationFollow;
};

/**
 * Fails unless the instance is ready, with the step that follows it until it is.
 *
 * @param tenant - The instance as CCM returned it.
 * @param word - The word its step names the instance by, as {@link followStep} takes it.
 *
 * @throws {CommandError} `instance-not-ready` if it is in any other state.
 */
export const requireReady = (tenant: Tenant, word?: string) => {
  if (tenant.state === "READY") {
    return;
  }

  throw new CommandError({
    code: "instance-not-ready",
    message: `${tenant.name} is not ready.`,
    rows: [["State", tenant.state]],
    next: [followStep(tenant, "ready", "fix", word)],
  });
};
