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

/**
 * Fails with an error nothing maps, whose message holds a bearer token. Reading its `request`
 * prints a warning, as a deprecated getter of a library's object does.
 */
export class Crash extends CommerceCommand<typeof Crash> {
  static override id = "crash";
  static override enableJsonFlag = true;
  protected readonly failure = Object.defineProperty(
    new Error("Request with Bearer crash-token failed"),
    "request",
    {
      enumerable: true,
      get: () => {
        this.output.log.warn("request-read");

        return { method: "GET" };
      },
    }
  );

  override async run() {
    return await Promise.reject(this.failure);
  }
}
