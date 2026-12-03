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

import {
  CommandError,
  EXIT_CODES,
} from "@aio-cli-plugin-commerce/common/errors";

import type { CommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import type { Tenant } from "#lib/commerce-cloud-manager/types";

const isComplete = (operation: "create" | "delete" | "status", state: string) =>
  operation === "delete"
    ? state === "DEPROVISIONED"
    : state === "READY" ||
      (operation === "status" && state === "DEPROVISIONED");

/** Observe exact tenant identity; only accepted deletion permits a 404 completion. */
export const waitForTenant = async (
  client: CommerceCloudManagerClient,
  initial: Tenant,
  options: {
    operation: "create" | "delete" | "status";
    timeoutMs: number;
    signal?: AbortSignal;
    intervalMs?: number;
    onCheck?: (instance: Tenant, retry?: number) => void;
  }
) => {
  const deadline = new AbortController();

  const timer = setTimeout(() => {
    deadline.abort();
  }, options.timeoutMs);

  const signal = options.signal
    ? AbortSignal.any([options.signal, deadline.signal])
    : deadline.signal;

  let latest = initial;
  let retries = 0;

  const observe: () => Promise<{
    instance: Tenant;
    completed: boolean;
    timedOut: boolean;
  }> = async () => {
    signal.throwIfAborted();

    try {
      latest = await client.getTenant(
        { ownerId: initial.ownerId, tenantId: initial.tenantId },
        { signal }
      );

      retries = 0;
    } catch (error) {
      if (signal.aborted) {
        throw error;
      }

      if (
        options.operation === "delete" &&
        error instanceof CommandError &&
        error.status === 404
      ) {
        latest = { ...latest, state: "DEPROVISIONED" };
      } else if (
        error instanceof CommandError &&
        error.retryable &&
        retries < 3
      ) {
        retries += 1;

        options.onCheck?.(latest, retries);

        await timers.setTimeout(
          Math.min(error.retryAfterMs ?? 1000 * 2 ** (retries - 1), 30_000),
          undefined,
          { signal }
        );

        return await observe();
      } else {
        throw error;
      }
    }

    options.onCheck?.(latest);

    if (latest.state === "ERROR") {
      throw new CommandError({
        code: "operation-failed",
        message: "The instance operation failed.",
        hint: "Inspect this exact instance before retrying.",
        details: { instance: latest },
      });
    }

    if (isComplete(options.operation, latest.state)) {
      return { instance: latest, completed: true, timedOut: false };
    }

    await timers.setTimeout(options.intervalMs ?? 5000, undefined, { signal });

    return await observe();
  };

  try {
    if (options.operation !== "delete" && initial.state === "ERROR") {
      throw new CommandError({
        code: "operation-failed",
        message: "The instance operation failed.",
        hint: "Inspect this exact instance before retrying.",
        details: { instance: initial },
      });
    }

    if (
      options.operation !== "delete" &&
      isComplete(options.operation, initial.state)
    ) {
      return { instance: initial, completed: true, timedOut: false };
    }

    return await observe();
  } catch (error) {
    if (options.signal?.aborted === true) {
      throw new CommandError({
        code: "follow-cancelled",
        message: `Stopped following ${latest.tenantId}. The operation keeps going.`,
        exitCode: EXIT_CODES.INTERRUPTED,
        details: { instance: latest },
      });
    }

    if (deadline.signal.aborted) {
      return { instance: latest, completed: false, timedOut: true };
    }

    throw error;
  } finally {
    clearTimeout(timer);
  }
};
