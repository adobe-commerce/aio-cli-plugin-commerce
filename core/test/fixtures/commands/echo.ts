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

/** Returns the values after its key, or what stdin holds when the first value is `-`. */
export class Echo extends CommerceCommand<typeof Echo> {
  static override id = "echo";
  static override enableJsonFlag = true;
  static override strict = false;
  static override args = {
    key: Args.string({ required: true }),
    value: Args.string(),
  };

  override async run() {
    const [, ...values] = this.positionals;

    return {
      values: values[0] === "-" ? [await this.input.read("value")] : values,
    };
  }
}
