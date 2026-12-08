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

import { instanceUrls } from "#lib/instance/context/url";

import type { Tenant } from "#lib/ccm/types";

/**
 * The next step that follows an instance until it is ready or gone: `info --follow` by its base
 * URL, or `list` for an instance without one, which no command can name.
 *
 * @param tenant - The instance as CCM returned it.
 * @param until - The state the step waits for.
 * @param tone - `fix` for an error's recovery, worded as an order, or `option` for a suggestion.
 */
export const followStep = (
  tenant: Tenant,
  until: "ready" | "gone",
  tone: "fix" | "option"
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
    command: ["aio", "commerce", "instance", "info", baseUrl, "--follow"],
  };
};
