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
  CommerceCommand,
  createRequestHooks,
} from "@adobe/aio-cli-lib-commerce";
import { Flags } from "@oclif/core";
import ky from "ky";

/** Reads the example service's status with the token it is given, through core's request hooks. */
export class ReadStatus extends CommerceCommand<typeof ReadStatus> {
  static override id = "read-status";
  static override enableJsonFlag = true;
  static override flags = { token: Flags.string({ required: true }) };

  override async run() {
    return await ky
      .get("https://service.example.com/status", {
        headers: { Authorization: `Bearer ${this.flags.token}` },
        hooks: createRequestHooks(this.diagnostics),
      })
      .json();
  }
}
