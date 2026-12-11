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
import * as v from "valibot";

/** Returns the instance `requireInstance` resolves through the `commerce:instance:resolve` hook. */
export class Target extends CommerceCommand<typeof Target> {
  static override id = "target";
  static override enableJsonFlag = true;
  static override flags = commerceFlags.instance;

  override async run() {
    return await this.requireInstance(this.flags.instance, {
      answer: v.nullable(
        v.object({
          baseUrl: v.string(),
          source: v.picklist(["selector", "local", "global"]),
        })
      ),
      next: [{ label: "Pick one", command: ["aio", "pick"] }],
    });
  }
}
