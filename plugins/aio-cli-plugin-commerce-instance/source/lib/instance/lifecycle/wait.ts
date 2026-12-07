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

import timers from "node:timers/promises";

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import type { FollowOperation } from "@adobe/aio-cli-lib-commerce";
import { HTTPError } from "ky";

import type { CommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import type { Tenant } from "#lib/commerce-cloud-manager/types";
import { tenantBaseUrl } from "#lib/instance/context/url";

/** What the command waits for: a creation, a deletion, or any end state. */
type Operation = "create" | "delete" | "status";

const RETRY_LIMIT = 3;
const POLL_INTERVAL_MS = 5000;
const MAX_RETRY_DELAY_MS = 30_000;

const ACTIVITIES = {
  create: "creating",
  delete: "deleting",
  status: "following",
} as const;

/**
 * Whether the operation reached its end in this state.
 *
 * @param operation - What the command waits for.
 * @param state - The instance's CCM state.
 */
export const isComplete = (operation: Operation, state: string) =>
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
        tenantId: instance.tenantId,
        name: instance.name,
        state: instance.state,
      },
    },
  });

// CCM answers 404 for an instance it has finished deleting.
const isGone = (error: CommandError) =>
  error.cause instanceof HTTPError && error.cause.response.status === 404;

/**
 * The follow of an instance's CCM operation: it reads the instance until the operation ends,
 * retries a read that may pass later up to three times in a row, and fails when the instance
 * reaches `ERROR`. Only a deletion counts a 404 as the end.
 *
 * @param client - The CCM client.
 * @param initial - The instance as the command last read it.
 * @param options - What the command waits for, and the base URL it was given.
 */
export const followTenant = (
  client: CommerceCloudManagerClient,
  initial: Tenant,
  options: { operation: Operation; baseUrl?: string }
) => {
  const { operation } = options;
  const baseUrl = options.baseUrl ?? tenantBaseUrl(initial);

  // Read once, retrying what may pass later. A deleted instance reads as DEPROVISIONED.
  const read: (
    latest: Tenant,
    control: Parameters<FollowOperation<Tenant>["poll"]>[0],
    attempt?: number
  ) => Promise<Tenant> = async (latest, control, attempt = 0) => {
    const { signal, retrying } = control;

    try {
      return await client.getTenant(
        { ownerId: initial.ownerId, tenantId: initial.tenantId },
        { signal }
      );
    } catch (error) {
      if (
        operation === "delete" &&
        error instanceof CommandError &&
        isGone(error)
      ) {
        return { ...latest, state: "DEPROVISIONED" };
      }

      if (
        !(error instanceof CommandError) ||
        !error.retryable ||
        attempt >= RETRY_LIMIT ||
        signal.aborted
      ) {
        throw error;
      }

      retrying({
        reason: error.message.replace(/\.$/u, ""),
        attempt: attempt + 1,
        limit: RETRY_LIMIT,
      });

      await timers.setTimeout(
        Math.min(error.retryAfterMs ?? 1000 * 2 ** attempt, MAX_RETRY_DELAY_MS),
        undefined,
        { signal }
      );

      return await read(latest, control, attempt + 1);
    }
  };

  const operationFollow: FollowOperation<Tenant> = {
    id: initial.tenantId,
    initial,
    activity: `${ACTIVITIES[operation]} ${initial.name}`,
    describe: (tenant) => [
      `${tenant.name} (${tenant.tenantId}) is ${tenant.state}.`,
    ],
    resume:
      baseUrl === undefined
        ? ["aio", "commerce", "instance", "list"]
        : [
            "aio",
            "commerce",
            "instance",
            "get",
            "--instance",
            baseUrl,
            "--follow",
          ],
    async *poll(control) {
      if (operation !== "delete" && initial.state === "ERROR") {
        throw failed(initial);
      }

      if (operation !== "delete" && isComplete(operation, initial.state)) {
        return;
      }

      let latest = initial;

      for (;;) {
        // oxlint-disable-next-line no-await-in-loop -- Each read waits for the one before it.
        latest = await read(latest, control);

        yield latest;

        if (latest.state === "ERROR") {
          throw failed(latest);
        }

        if (isComplete(operation, latest.state)) {
          return;
        }

        // oxlint-disable-next-line no-await-in-loop -- Each read waits for the one before it.
        await timers.setTimeout(POLL_INTERVAL_MS, undefined, {
          signal: control.signal,
        });
      }
    },
  };

  return operationFollow;
};
