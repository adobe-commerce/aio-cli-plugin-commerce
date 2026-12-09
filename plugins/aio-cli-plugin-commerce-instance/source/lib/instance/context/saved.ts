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

import { aliasesOf } from "#lib/instance/context/aliases";
import { savedInstances } from "#lib/instance/context/store";

import type { parseInstanceUrl } from "#lib/instance/context/url";

/**
 * Refuses a PaaS instance the user typed that isn't saved on this computer, as the selection here
 * or globally or as an alias. It may be a typo or a URL someone else gave them, so aio's login
 * never goes to it. A SaaS host is always Adobe's, so a SaaS instance passes.
 *
 * @param instance - The instance the selector named.
 * @param readOrg - Reads the organization aio has selected, whose aliases count.
 *
 * @throws {CommandError} `instance-not-saved`, exit 2, for a PaaS instance that isn't saved.
 */
export const requireSaved = async (
  instance: ReturnType<typeof parseInstanceUrl>,
  readOrg: () => Promise<string>
) => {
  if (instance.type === "saas") {
    return;
  }

  const selected = savedInstances(process.cwd()).some(
    ({ baseUrl }) => baseUrl === instance.baseUrl
  );

  const aliases = await aliasesOf(instance.baseUrl, readOrg);

  if (!selected && aliases.length === 0) {
    throw new CommandError({
      code: "instance-not-saved",
      exit: "usage",
      message: `${instance.baseUrl} isn't a saved Commerce instance, so the command won't send your aio login to it.`,
      next: [
        {
          label: "Save it with an alias, then pass the alias",
          command: [
            "aio",
            "commerce",
            "instance",
            "alias",
            instance.baseUrl,
            "<NAME>",
          ],
        },
      ],
      details: { baseUrl: instance.baseUrl },
    });
  }
};
