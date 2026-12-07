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

import { commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { Flags } from "@oclif/core";
import open from "open";

import { adminDestination } from "#commands/open/navigation";
import { instanceArgs, InstanceCommand } from "#lib/instance/command";
import { resolveTenant } from "#lib/instance/context/resolve";

/** Open supported Admin navigation, or print its URL. */
export default class Open extends InstanceCommand<typeof Open> {
  static override enableJsonFlag = true;
  static override summary =
    "Open the Commerce Admin or Optimizer Studio of a SaaS instance";
  static override description =
    "Without <instance>, it opens the saved instance. It prints the Admin URL, and opens it in the browser only on a terminal.";
  static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> <INSTANCE> --no-open",
  ];
  static override args = instanceArgs;
  static override flags = {
    ...commerceFlags.json,
    open: Flags.boolean({
      description:
        "Open the Admin in the browser on a terminal (the default). With --no-open, only print the URL.",
      default: true,
      allowNo: true,
    }),
  };

  override async run() {
    const { flags, input, output } = this;

    const { tenant } = await resolveTenant(this.args.instance, {
      session: this.session,
      input,
      output,
    });

    const url = adminDestination(tenant);

    if (flags.open && input.interactive) {
      output.log.step(`Opening the Admin of ${tenant.name} in your browser.`);

      await open(url, { wait: false });
    }

    output.print(url);

    return { url };
  }
}
