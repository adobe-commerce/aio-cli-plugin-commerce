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

import { CommerceCommand, readSelectedOrg } from "@adobe/aio-cli-lib-commerce";
import { Flags } from "@oclif/core";

/**
 * Reads the organization selected in aio, then the user's token, as a command that calls a service
 * does. It returns the organization and the token's length, never the token.
 */
export class Token extends CommerceCommand<typeof Token> {
  static override id = "token";
  static override enableJsonFlag = true;
  static override flags = {
    login: Flags.boolean({ allowNo: true, default: true }),
  };

  override async run() {
    const org = await readSelectedOrg();
    const token = await this.readToken({ login: this.flags.login });

    return { org, length: token.length };
  }
}
