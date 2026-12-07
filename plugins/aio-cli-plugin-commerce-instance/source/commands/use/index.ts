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

import {
  InstanceCommand,
  instanceArgs,
  instanceFlag,
} from "#lib/instance/command";
import { askInstance, selectInstance } from "#lib/instance/context/resolve";
import { setInstance } from "#lib/instance/context/store";
import { nextStep } from "#lib/instance/next";
import { previewTarget } from "#lib/instance/preview";

/** Save a URL-only global default, or preview the exact configuration change. */
export default class Use extends InstanceCommand<typeof Use> {
  static override enableJsonFlag = true;
  static override summary =
    "Select the Commerce instance that commands use when you don't name one";
  static override description =
    "It saves the instance in aio's global config. Without <instance>, it asks on a terminal. An app project's .aio binding wins over it in that project's folder.";
  static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> <INSTANCE>",
    "<%= config.bin %> <%= command.id %> <BASE_URL> --dry-run",
  ];
  static override args = instanceArgs;
  static override flags = {
    ...instanceFlag,
    ...commerceFlags.dryRun,
  };

  override async run() {
    const { flags, input, output } = this;
    const selector = this.args.instance ?? flags.instance;

    const target =
      selector === undefined
        ? await askInstance({ session: this.session, input })
        : await selectInstance(selector, { session: this.session });

    if (flags["dry-run"]) {
      return this.preview({
        target: previewTarget(target, true),
        changes: [
          {
            action: "select",
            resource: "commerce.instance",
            summary: `Would save ${target.baseUrl} as the default instance.`,
          },
        ],
      });
    }

    const { outcome, instance, previous } = setInstance(target.baseUrl);

    output.receipt(instance.baseUrl, [
      ["Selected", target.tenant?.name ?? instance.baseUrl],
      ["Base URL", instance.baseUrl],
      ["Type", instance.type],
      ["Organization", instance.orgId],
      [
        "Previous",
        outcome === "unchanged" ? "unchanged" : (previous?.baseUrl ?? "none"),
      ],
    ]);

    output.log.info(
      nextStep("Check that it answers.", ["commerce", "instance", "doctor"])
    );

    return { outcome, instance, previous };
  }
}
