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
  InstanceCommand,
  instanceFlag,
  previewFlag,
} from "#source/lib/instance/command";
import {
  resolveInstance,
  selectInstance,
} from "#source/lib/instance/context/resolve";
import { setInstance } from "#source/lib/instance/context/store";
import { preview } from "#source/lib/instance/preview";

/** Save a URL-only global default, or preview the exact configuration change. */
export default class Use extends InstanceCommand {
  static override enableJsonFlag = true;
  static override description = "Select the global Commerce instance base URL";
  static override flags = {
    ...InstanceCommand.flags,
    ...instanceFlag,
    ...previewFlag,
  };

  override async run() {
    const { flags } = await this.parse(Use);

    const target =
      flags.instance === undefined
        ? await selectInstance(this.jsonEnabled())
        : await resolveInstance(flags.instance, this.jsonEnabled());

    if (flags["dry-run"]) {
      return this.preview(
        preview(
          target,
          [
            {
              action: "select",
              resource: "commerce.instance",
            },
          ],
          true
        )
      );
    }

    return this.output({
      instance: setInstance(target.baseUrl),
      dryRun: false,
    });
  }
}
