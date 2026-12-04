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

/** Stops as Ctrl-C during `--follow` does: exit 130, the operation id on stderr. */
export class Interrupt extends CommerceCommand<typeof Interrupt> {
  static override enableJsonFlag = true;
  protected readonly failure = new CommandError({
    code: "follow-cancelled",
    exitCode: 130,
    message: "Stopped following op-1. It keeps running.",
  });

  override async run() {
    return await Promise.reject(this.failure);
  }
}
