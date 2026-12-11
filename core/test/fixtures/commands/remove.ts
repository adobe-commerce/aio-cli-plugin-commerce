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

import { CommerceCommand, commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { Flags } from "@oclif/core";

/**
 * Removes a thing after a confirmation, or previews it with `--dry-run`. With `--file` or
 * `--folder`, the thing is an entry of that local file or of a file in that folder.
 */
export class Remove extends CommerceCommand<typeof Remove> {
  static override id = "remove";
  static override enableJsonFlag = true;
  static override flags = {
    ...commerceFlags.dryRun,
    ...commerceFlags.yes,
    severe: Flags.boolean(),
    file: Flags.string(),
    folder: Flags.string(),
  };

  override async run() {
    const { file, folder } = this.flags;

    if (this.flags["dry-run"] && (file !== undefined || folder !== undefined)) {
      return this.preview({
        target: { org: null, instance: null, file, folder },
        changes: [
          {
            action: "remove",
            resource: "entry",
            id: "alpha",
            summary: "Would remove alpha.",
            rows: [["Entry", "alpha"]],
          },
        ],
        note: "Only the file was checked.",
      });
    }

    if (this.flags["dry-run"]) {
      return this.preview({
        target: {
          org: "org@AdobeOrg",
          instance: {
            id: "t-1",
            name: "alpha",
            baseUrl: "https://a.example.com",
            type: "saas",
          },
        },
        changes: [
          {
            action: "delete",
            resource: "thing",
            id: "t-1",
            summary: "Would delete alpha.",
            irreversible: true,
          },
        ],
      });
    }

    await this.confirm({
      action: "delete",
      target: "alpha",
      effects: ["Its data goes too."],
      irreversible: true,
      typeToConfirm: this.flags.severe ? "alpha" : undefined,
      details: { planId: "plan-3" },
      next: [
        {
          label: "Start the reviewed plan",
          command: ["aio", "remove", "--plan", "plan-3"],
        },
      ],
    });

    this.output.next({
      label: "Check what is left",
      command: ["aio", "remove", "--dry-run"],
    });

    return { removed: true };
  }
}
