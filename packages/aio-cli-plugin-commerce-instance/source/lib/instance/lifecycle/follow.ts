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

import { isLiveTerminal } from "@aio-cli-plugin-commerce/common/output/streams";
import type { Output } from "@aio-cli-plugin-commerce/common/output/streams";
import { spinner } from "@clack/prompts";

import type { CommerceCloudManagerClient } from "#lib/commerce-cloud-manager/api-client";
import type { Tenant } from "#lib/commerce-cloud-manager/types";
import { tenantBaseUrl } from "#lib/instance/context/url";
import { waitForTenant } from "#lib/instance/lifecycle/wait";

/** Follow with terminal redraws or sparse heartbeat lines, never JSON progress. */
export const followTenant = async (
  client: CommerceCloudManagerClient,
  initial: Tenant,
  options: {
    operation: "create" | "delete" | "status";
    timeoutMs: number;
    output: Output;
    json: boolean;
    baseUrl?: string;
  }
) => {
  const controller = new AbortController();

  const interrupt = () => {
    controller.abort();
  };

  const { output } = options;
  const terminal = !options.json && isLiveTerminal(output);

  const progress = terminal
    ? spinner({ output: output.stdout, onCancel: interrupt })
    : undefined;

  let lastState: string | undefined;
  let lastMessage = `${initial.tenantId}: ${initial.state}; awaiting first check`;

  const heartbeat =
    !options.json && !terminal
      ? setInterval(() => {
          output.log.info(lastMessage);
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
          output.log.info(message);
        }

        lastState = state;
      },
    });

    if (result.timedOut) {
      process.exitCode = 4;

      const baseUrl = options.baseUrl ?? tenantBaseUrl(result.instance);

      const resume = `aio commerce instance get --instance ${baseUrl ?? "<base-url-from-instance-list>"} --follow`;

      const hint = `The remote operation continues. ${baseUrl === undefined ? "Find this tenant's URL with aio commerce instance list --json, then run" : "Continue with"}: ${resume}`;

      output.log.warn(hint);

      return { ...result, resume, hint };
    }

    return result;
  } finally {
    clearInterval(heartbeat);

    process.removeListener("SIGINT", interrupt);

    progress?.clear();
  }
};
