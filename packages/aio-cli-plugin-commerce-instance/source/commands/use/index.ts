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

import { dryRunFlag } from "@adobe-commerce/common/flags";

import { InstanceCommand, instanceFlag } from "#lib/instance/command";
import { resolveInstance, selectInstance } from "#lib/instance/context/resolve";
import { setInstance } from "#lib/instance/context/store";
import { preview } from "#lib/instance/preview";

/** Save a URL-only global default, or preview the exact configuration change. */
export default class Use extends InstanceCommand<typeof Use> {
  static override enableJsonFlag = true;
  static override description = "Select the global Commerce instance base URL";
  static override flags = {
    ...instanceFlag,
    ...dryRunFlag,
  };

  override async run() {
    const { flags } = this;

    const target =
      flags.instance === undefined
        ? await selectInstance(this.promptContext)
        : await resolveInstance(flags.instance, this.promptContext);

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

    return this.result({
      instance: setInstance(target.baseUrl),
      dryRun: false,
    });
  }
}
