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

import { LOGIN_HINT } from "#auth";
import { CommerceCommand } from "#command";
import { CommandError } from "#errors";
import type { ErrorMapper } from "#errors";
import { ServiceError } from "#test/fixtures/commands/service-error";

const mapServiceError: ErrorMapper = (error) =>
  error instanceof ServiceError
    ? new CommandError({
        code: "service-unavailable",
        message: error.message,
        retryable: true,
        status: error.status,
      })
    : undefined;

/**
 * Fails with a service error that the plugin's mapper turns into a command error. With
 * `--logged-out`, the service error wraps the command error of a failed token read, as a client
 * that reads the token itself does.
 */
export class CallService extends CommerceCommand<typeof CallService> {
  static override enableJsonFlag = true;
  static override flags = { "logged-out": Flags.boolean() };
  protected override readonly errorMappers = [mapServiceError];

  override async run() {
    const cause = this.flags["logged-out"]
      ? new CommandError({
          code: "not-logged-in",
          message: "aio is not logged in.",
          hint: LOGIN_HINT,
        })
      : undefined;

    return await Promise.reject(
      new ServiceError("The service is down.", { cause })
    );
  }
}
