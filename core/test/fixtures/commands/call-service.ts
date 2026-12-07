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

import { CommandError, CommerceCommand } from "@adobe/aio-cli-lib-commerce";
import { Flags } from "@oclif/core";

import { ServiceError } from "#test/fixtures/commands/service-error";

/**
 * Fails with a service error that the command's mapper turns into a command error. With
 * `--logged-out`, the service error wraps the command error of a failed token read, as a client
 * that reads the token itself does.
 */
export class CallService extends CommerceCommand<typeof CallService> {
  static override id = "call-service";
  static override enableJsonFlag = true;
  static override flags = { "logged-out": Flags.boolean() };

  // oxlint-disable-next-line class-methods-use-this -- It overrides the base's mapper.
  protected override mapError = (error: Error) =>
    error instanceof ServiceError
      ? new CommandError({
          code: "service-unavailable",
          message: error.message,
          retryable: true,
          retryAfterMs: 2000,
          details: {
            service: {
              name: "Example service",
              code: "BUSY",
              message: "Try later.",
            },
          },
        })
      : undefined;

  override async run() {
    const cause = this.flags["logged-out"]
      ? new CommandError({
          code: "not-logged-in",
          message: "aio is not logged in.",
        })
      : undefined;

    return await Promise.reject(
      new ServiceError("The service is down.", { cause })
    );
  }
}
