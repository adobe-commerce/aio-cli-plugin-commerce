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
import { HTTPError } from "ky";

import { wordOf } from "#lib/commerce-cloud-manager/words";
import { followStep } from "#lib/instance/next";

import type { FollowOperation } from "@adobe/aio-cli-lib-commerce";
import type { Options } from "ky";
import type { CommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import type { Tenant } from "#lib/commerce-cloud-manager/types";

/** What the command waits for: a creation, a deletion, or any end state. */
type Operation = "create" | "delete" | "status";

const POLL_INTERVAL_MS = 5000;

const ACTIVITIES = {
  create: "creating",
  delete: "deleting",
  status: "following",
} as const;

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
      ["State", wordOf(instance.state)],
    ],
    details: {
      instance: {
        tenantId: instance.tenantId,
        name: instance.name,
        state: wordOf(instance.state),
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
    if (
      error instanceof CommandError &&
      error.cause instanceof HTTPError &&
      error.cause.response.status === 404
    ) {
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
 * @param options - What the command waits for.
 */
export const followTenant = (
  client: CommerceCloudManagerClient,
  initial: Tenant,
  { operation }: { operation: Operation }
) => {
  const operationFollow: FollowOperation<Tenant> = {
    id: initial.tenantId,
    initial,
    activity: `${ACTIVITIES[operation]} ${initial.name}`,
    describe: (tenant) => [
      `${tenant.name} (${tenant.tenantId}) is ${wordOf(tenant.state)}.`,
    ],
    resume: [
      "aio",
      ...followStep(initial, operation === "delete" ? "gone" : "ready").command,
    ],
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
 *
 * @throws {CommandError} `instance-not-ready` if it is in any other state.
 */
export const requireReady = (tenant: Tenant) => {
  if (tenant.state === "READY") {
    return;
  }

  const { label, command } = followStep(tenant, "ready");

  throw new CommandError({
    code: "instance-not-ready",
    message: `${tenant.name} is not ready.`,
    rows: [["State", wordOf(tenant.state)]],
    next: [{ label, command: ["aio", ...command] }],
  });
};
