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
import { getPackageManager } from "@adobe/aio-cli-lib-commerce/project";
import { Flags } from "@oclif/core";

/** Adds a package to the project at `--root` under a spinner, as a plugin's install does. */
export class Install extends CommerceCommand<typeof Install> {
  static override id = "install";
  static override flags = { root: Flags.string({ required: true }) };

  override async run() {
    const { output } = this;
    const manager = await getPackageManager(this.flags.root);

    await output.spinner("Installing zod", async () => {
      await manager.add(["zod@^3"], { quiet: output.quiet });
    });
  }
}
