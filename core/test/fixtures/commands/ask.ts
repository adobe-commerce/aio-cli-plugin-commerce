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
import { Args } from "@oclif/core";
import * as v from "valibot";

/** Asks another plugin through the `test:ask` hook and returns its answer. */
export class Ask extends CommerceCommand<typeof Ask> {
  static override id = "ask";
  static override enableJsonFlag = true;
  static override args = { question: Args.string({ required: true }) };

  override async run() {
    return await this.runHook({
      event: "test:ask",
      options: { question: this.args.question },
      answer: v.object({ answer: v.string() }),
      provider: "@adobe/aio-cli-plugin-answers",
    });
  }
}
