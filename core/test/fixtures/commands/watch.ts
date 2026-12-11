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

import {
  CommandError,
  CommerceCommand,
  commerceFlags,
} from "@adobe/aio-cli-lib-commerce";
import { HTTPError } from "ky";

import { operation } from "#test/fixtures/operation";

/** Turns a failed request to the example service into an error that can pass later. */
const mapServiceError = (error: Error) =>
  error instanceof HTTPError
    ? new CommandError({
        code: "service-unavailable",
        message: "The service is busy.",
        retryable: true,
      })
    : undefined;

/** Follows op-1 with `--follow` and `--timeout`. */
export class Watch extends CommerceCommand<typeof Watch> {
  static override id = "watch";
  static override enableJsonFlag = true;
  static override flags = commerceFlags.follow;

  protected override mapError = mapServiceError;

  override async run() {
    const followed = await this.follow(operation());

    return { state: followed.state, timedOut: followed.timedOut };
  }
}
