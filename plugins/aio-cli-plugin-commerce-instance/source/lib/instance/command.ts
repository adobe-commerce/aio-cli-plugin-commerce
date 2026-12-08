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

import { CommerceCommand } from "@adobe/aio-cli-lib-commerce";
import { Args } from "@oclif/core";

import { createSession } from "#lib/auth/session";
import { createCommerceCloudManagerClient } from "#lib/ccm/api-client";
import { mapKyError } from "#lib/ccm/errors";

import type { Command } from "@oclif/core";
import type { Session } from "#lib/auth/session";
import type { CommerceCloudManagerClient } from "#lib/ccm/api-client";

/** `<instance>`, the instance a command acts on. */
export const instanceArgs = {
  instance: Args.string({
    description: "The instance's base URL, tenant id or alias.",
  }),
};

/** The base of every `aio commerce instance` command. */
export abstract class InstanceCommand<
  T extends typeof Command,
> extends CommerceCommand<T> {
  #session?: Session;
  #ccm?: CommerceCloudManagerClient;

  protected override mapError = mapKyError;

  /** The command's `readSelectedOrg`, for the helpers that take it. */
  protected readonly readOrg = async () => await this.readSelectedOrg();

  /** The command's aio session, which reads a token for each request. */
  protected get session() {
    this.#session ??= createSession(async () => await this.readToken());

    return this.#session;
  }

  /** The command's Commerce Cloud Manager client. */
  protected get ccm() {
    this.#ccm ??= createCommerceCloudManagerClient({
      auth: this.session,
      diagnostics: this.diagnostics,
    });

    return this.#ccm;
  }
}
