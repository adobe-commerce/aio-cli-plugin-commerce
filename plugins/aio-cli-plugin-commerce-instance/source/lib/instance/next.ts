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

import { formatCommand } from "@adobe/aio-cli-lib-commerce/output";

import type { Tenant } from "#lib/commerce-cloud-manager/types";
import { tenantBaseUrl } from "#lib/instance/context/url";

/**
 * A next step for a message on stderr: what to do, then the command on its own line, which core
 * shows as a command.
 *
 * @param label - What the command does, as a sentence.
 * @param command - The words after `aio`.
 */
export const nextStep = (label: string, command: readonly string[]) =>
  `${label}\n\`${formatCommand(["aio", ...command])}\``;

/**
 * The next step that follows an instance until it is ready or gone: `info --follow` by its base
 * URL. An instance without a base URL yet can't be named, so the step lists the instances instead,
 * which shows its state.
 *
 * @param tenant - The instance as CCM returned it.
 * @param until - The state the step waits for.
 *
 * @returns What the step does and its words after `aio`.
 */
export const followStep = (tenant: Tenant, until: "ready" | "gone") => {
  const baseUrl = tenantBaseUrl(tenant);

  return baseUrl === undefined
    ? {
        label: "List the instances to see when it has a base URL",
        command: ["commerce", "instance", "list"],
      }
    : {
        label: `Follow it until it is ${until}`,
        command: ["commerce", "instance", "info", baseUrl, "--follow"],
      };
};
