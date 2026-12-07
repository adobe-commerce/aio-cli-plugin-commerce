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

import { CommerceCommand, commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { Flags } from "@oclif/core";

/** Logs a message and returns the parsed flags, with a diagnostic that holds a token. */
export class Greet extends CommerceCommand<typeof Greet> {
  static override id = "greet";
  static override enableJsonFlag = true;
  static override flags = {
    name: Flags.string({ required: true }),
    ...commerceFlags.follow,
  };

  override async run() {
    this.diagnostics.debug("greeting", { token: "diagnostic-token" });

    this.output.log.info(`Hello ${this.flags.name}`);

    return await Promise.resolve({
      greeting: this.flags.name,
      timeoutMs: this.flags.timeout ?? null,
    });
  }
}
