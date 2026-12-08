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
import { Flags } from "@oclif/core";

import { operation } from "#test/fixtures/operation";

/**
 * Follows op-1 without follow flags, for at most two minutes, as a hook does. With `--watcher`, a
 * background process keeps following it.
 */
export class Hook extends CommerceCommand<typeof Hook> {
  static override id = "hook";
  static override enableJsonFlag = true;
  static override flags = {
    state: Flags.string({ multiple: true, default: [] }),
    end: Flags.string({ options: ["done", "fail", "hang"], default: "done" }),
    watcher: Flags.boolean(),
  };

  override async run() {
    const followed = await this.follow({
      ...operation(this.flags, 120_000),
      ...(this.flags.watcher && { watcherLog: "/tmp/op-1.log" }),
    });

    return { state: followed.state, timedOut: followed.timedOut };
  }
}
