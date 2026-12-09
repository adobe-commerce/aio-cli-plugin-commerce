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

import open from "open";

import { instanceArgs, InstanceCommand } from "#lib/instance/command";
import { resolveTenant } from "#lib/instance/context/resolve";
import { adminDestination } from "#lib/instance/context/url";
import { requireReady } from "#lib/instance/lifecycle/wait";
import { nameTenant } from "#lib/instance/rows";

/** Open the Admin of an instance in the browser, and print its URL. */
export default class Open extends InstanceCommand<typeof Open> {
  static override summary =
    "Open the Commerce Admin or Optimizer Studio of a SaaS instance";
  static override description =
    "For an Adobe Commerce as a Cloud Service instance it opens the Commerce Admin in Experience Cloud, and for an Adobe Commerce Optimizer instance its Optimizer Studio. It opens the browser only on a terminal and always prints the URL. Without <instance>, it opens the saved instance. A script gets an instance's URLs from aio commerce instance info --json.";
  static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> <INSTANCE>",
  ];
  static override args = instanceArgs;

  override async run() {
    const { input, output } = this;

    const { tenant } = await resolveTenant(this.args.instance, {
      ccm: this.ccm,
      readOrg: this.readOrg,
      input,
      output,
      diagnostics: this.diagnostics,
      command: this.input.command,
    });

    requireReady(tenant);

    const url = adminDestination(tenant);

    if (input.interactive) {
      output.log.step(
        `Opening the Admin of ${await nameTenant(tenant, this.readOrg)} in your browser.`
      );

      await open(url, { wait: false });
    } else {
      this.diagnostics.debug("Skipped the browser, no terminal to open it", {
        url,
      });
    }

    output.print(url, url);
  }
}
