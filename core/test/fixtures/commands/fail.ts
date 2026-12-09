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
import { emphasize } from "@adobe/aio-cli-lib-commerce/output";

/**
 * Fails with a command error, wrapped in another error, with a possible cause, rows, next steps and
 * secret details.
 */
export class Fail extends CommerceCommand<typeof Fail> {
  static override id = "fail";
  static override enableJsonFlag = true;
  protected readonly failure = new Error("wrapped", {
    cause: new CommandError({
      code: "thing-missing",
      exit: "not-found",
      message: `No thing ${emphasize("t-1")}.`,
      possibleCauses: ["Was it deleted?"],
      hint: "Create it first.",
      rows: [["Thing", "t-1"]],
      next: [
        { label: "Create it with", command: ["aio", "thing", "create", "t 1"] },
      ],
      details: {
        id: "detail-only-value",
        token: "secret-token",
        headers: { Authorization: "Bearer header-token" },
        log: ["sent Bearer text-token"],
      },
    }),
  });

  override async run() {
    throw this.failure;
  }
}
