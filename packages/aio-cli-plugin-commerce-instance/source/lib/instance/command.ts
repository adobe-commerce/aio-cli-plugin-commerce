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

import { CommerceCommand } from "@aio-cli-plugin-commerce/common/command";
import { renderPreview } from "@aio-cli-plugin-commerce/common/preview";
import { Flags } from "@oclif/core";
import type { Command } from "@oclif/core";

import { createSession } from "#lib/auth/session";
import type { Session } from "#lib/auth/session";
import type { InstancePreview } from "#lib/instance/preview";

/** `--instance`, the base URL of the instance a command acts on. */
export const instanceFlag = {
  instance: Flags.string({
    description: "Instance base URL (not an ID or name)",
  }),
};

/** The base of every `aio commerce instance` command. */
export abstract class InstanceCommand<
  T extends typeof Command,
> extends CommerceCommand<T> {
  #session?: Session;

  /** The command's aio session, which reads the org and a token for each request. */
  protected get session() {
    this.#session ??= createSession(this.promptContext);

    return this.#session;
  }

  /**
   * Prints a result for people and returns it for `--json`.
   *
   * @param data - The command's result.
   */
  protected result<R>(data: R) {
    this.output.log.info(JSON.stringify(data, null, 2));

    return data;
  }

  /**
   * Prints a `--dry-run` for people and returns it for `--json`.
   *
   * @param data - The preview.
   */
  protected preview(data: InstancePreview) {
    renderPreview(this.output.log, data);

    return data;
  }
}
