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
import { Args, Flags } from "@oclif/core";
import type { Command } from "@oclif/core";

import { createSession } from "#lib/auth/session";
import type { Session } from "#lib/auth/session";
import { mapKyError } from "#lib/commerce-cloud-manager/errors";

/** `<instance>`, the instance a command acts on. */
export const instanceArgs = {
  instance: Args.string({
    description:
      "The instance's name, tenant id, instance id or base URL. A PaaS instance takes its base URL.",
  }),
};

/** `--instance`, the hidden older spelling of `<instance>`, which `missing-input` names. */
export const instanceFlag = {
  instance: Flags.string({ hidden: true }),
};

/** The base of every `aio commerce instance` command. */
export abstract class InstanceCommand<
  T extends typeof Command,
> extends CommerceCommand<T> {
  #session?: Session;

  protected override mapError = mapKyError;

  /** The command's aio session, which reads the org and a token for each request. */
  protected get session() {
    this.#session ??= createSession({
      readToken: async () => await this.readToken(),
    });

    return this.#session;
  }
}
