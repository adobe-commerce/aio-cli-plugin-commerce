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

/** Fails with a command error, wrapped in another error, that carries a hint and details with secrets. */
export class Fail extends CommerceCommand<typeof Fail> {
  static override enableJsonFlag = true;
  protected readonly failure = new Error("wrapped", {
    cause: new CommandError({
      code: "thing-missing",
      exitCode: 3,
      message: "No thing t-1.",
      hint: "Create it first.",
      details: {
        id: "t-1",
        token: "secret-token",
        headers: { Authorization: "Bearer header-token" },
        log: ["sent Bearer text-token"],
        gone: undefined,
      },
    }),
  });

  override async run() {
    return await Promise.reject(this.failure);
  }
}
