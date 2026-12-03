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

import { log, spinner } from "@clack/prompts";
import { Flags } from "@oclif/core";

import type { CommerceCloudManagerClient } from "#source/lib/commerce-cloud-manager/api-client";
import type { Tenant } from "#source/lib/commerce-cloud-manager/types";
import { tenantBaseUrl } from "#source/lib/instance/context/url";
import { waitForTenant } from "#source/lib/instance/lifecycle/wait";

/** Shared observation flags for lifecycle starts and asynchronous status reads. */
export const followFlags = {
  follow: Flags.boolean({
    description: "Follow the operation until a final state",
  }),
  timeout: Flags.string({
    description: "Maximum follow duration (default: 5m)",
    dependsOn: ["follow"],
  }),
};

/** Follow with terminal redraws or sparse heartbeat lines, never JSON progress. */
export const followTenant = async (
  client: CommerceCloudManagerClient,
  initial: Tenant,
  options: {
    operation: "create" | "delete" | "status";
    timeoutMs: number;
    json: boolean;
    baseUrl?: string;
  }
) => {
  const controller = new AbortController();

  const interrupt = () => {
    controller.abort();
  };

  const terminal = !options.json && process.stdout.isTTY;

  const progress = terminal
    ? spinner({ output: process.stdout, onCancel: interrupt })
    : undefined;

  let lastState: string | undefined;
  let lastMessage = `${initial.tenantId}: ${initial.state}; awaiting first check`;

  const heartbeat =
    !options.json && !terminal
      ? setInterval(() => {
          log.info(lastMessage, { output: process.stdout });
        }, 30_000)
      : undefined;

  process.once("SIGINT", interrupt);

  progress?.start(`Following ${initial.tenantId}`);

  try {
    const result = await waitForTenant(client, initial, {
      ...options,
      signal: controller.signal,
      onCheck: (instance, retry) => {
        const now = Date.now();

        const state = `${instance.state}${retry === undefined ? "" : `; retry ${retry}/3`}`;

        const message = `${instance.tenantId}: ${state}; checked ${new Date(now).toISOString()}`;

        lastMessage = message;

        if (progress) {
          progress.message(message);
        } else if (!options.json && state !== lastState) {
          log.info(message, { output: process.stdout });
        }

        lastState = state;
      },
    });

    if (result.timedOut) {
      process.exitCode = 4;

      const baseUrl = options.baseUrl ?? tenantBaseUrl(result.instance);

      const resume = `aio commerce instance get --instance ${baseUrl ?? "<base-url-from-instance-list>"} --follow`;

      const hint = `The remote operation continues. ${baseUrl === undefined ? "Find this tenant's URL with aio commerce instance list --json, then run" : "Continue with"}: ${resume}`;

      if (!options.json) {
        log.warn(hint, { output: process.stdout });
      }

      return { ...result, resume, hint };
    }

    return result;
  } finally {
    clearInterval(heartbeat);

    process.removeListener("SIGINT", interrupt);

    progress?.clear();
  }
};
