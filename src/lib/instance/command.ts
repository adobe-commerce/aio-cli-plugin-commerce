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

import { Flags } from "@oclif/core";

import { CommerceCommand } from "#source/lib/cli/command";
import { renderPreview } from "#source/lib/instance/preview";
import type { preview } from "#source/lib/instance/preview";

/** URL-only instance selection shared by commands with an existing target. */
export const instanceFlag = {
  instance: Flags.string({
    description: "Instance base URL (not an ID or name)",
  }),
};

/** Preview flags for commands that can change remote state or local context. */
export const previewFlag = {
  "dry-run": Flags.boolean({
    default: false,
    description: "Preview without executing mutations or saving context",
  }),
};

/** Base for `aio commerce instance` commands, adding instance previews. */
export abstract class InstanceCommand extends CommerceCommand {
  protected preview(data: ReturnType<typeof preview>) {
    if (!this.jsonEnabled()) {
      renderPreview(data);
    }

    return data;
  }
}
