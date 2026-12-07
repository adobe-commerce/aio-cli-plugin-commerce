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

import { getOrgId } from "#lib/auth/session";
import { readSavedInstance } from "#lib/instance/context/store";
import { parseInstanceUrl } from "#lib/instance/context/url";

/** What a plugin passes to the `commerce:instance:resolve` hook. */
export interface InstanceResolveOptions {
  /** The folder whose `.aio` to read, such as the root of the app project. */
  root: string;
  /** What the user passed to `-i, --instance`, if anything. */
  selector?: string;
}

/**
 * The `commerce:instance:resolve` hook, which other plugins run to learn the instance a command
 * acts on: the selector, else the instance bound in the `.aio` at `root`, else the global
 * selection. The `AIO_*` variables are never read, and the organization is not checked.
 *
 * @param options - The root and the selector.
 *
 * @returns The instance as `aio commerce instance use` saves it, with `source` set to `selector`,
 * `local` or `global`, or `null` when no instance is selected.
 *
 * @throws {CommandError} `invalid-instance-url`, `invalid-saas-host` or `invalid-saas-tenant` if
 * the selector is not an instance's base URL.
 * @throws {CommandError} `org-required` if a selector is given and aio has no organization selected.
 * @throws {CommandError} `invalid-context` if the saved entry is not an instance.
 */
export default function resolve({ root, selector }: InstanceResolveOptions) {
  return selector === undefined
    ? readSavedInstance(root)
    : {
        orgId: getOrgId(),
        ...parseInstanceUrl(selector),
        source: "selector" as const,
      };
}
