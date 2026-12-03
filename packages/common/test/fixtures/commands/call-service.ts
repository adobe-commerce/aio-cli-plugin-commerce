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

/** Fails with a service error that the plugin's mapper turns into a command error. */
export class CallService extends CommerceCommand<typeof CallService> {
  static override enableJsonFlag = true;
  protected override readonly errorMappers = [mapServiceError];
  protected readonly failure = new ServiceError("The service is down.");

  override async run() {
    return await Promise.reject(this.failure);
  }
}
