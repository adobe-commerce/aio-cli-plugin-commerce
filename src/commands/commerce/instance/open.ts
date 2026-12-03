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

import { InstanceCommand, instanceFlag } from "#source/lib/instance/command";
import {
  requireTenant,
  resolveInstance,
} from "#source/lib/instance/context/resolve";
import { adminDestination } from "#source/lib/instance/navigation";

/** Open supported Admin navigation, or return its URL under JSON. */
export default class Open extends InstanceCommand {
  static override enableJsonFlag = true;
  static override description = "Open Commerce Admin in Adobe Experience Cloud";
  static override flags = { ...InstanceCommand.flags, ...instanceFlag };

  override async run() {
    const { flags } = await this.parse(Open);

    const tenant = await requireTenant(
      await resolveInstance(flags.instance, this.jsonEnabled())
    );

    const url = adminDestination(tenant);

    if (!this.jsonEnabled()) {
      await open(url, { wait: false });
    }

    return this.output({ url });
  }
}
