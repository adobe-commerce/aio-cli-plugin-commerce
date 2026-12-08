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

import { commerceFlags, findSelectedOrg } from "@adobe/aio-cli-lib-commerce";
import { instanceContext } from "@adobe/aio-cli-lib-commerce/output";

import { InstanceCommand } from "#lib/instance/command";
import { readSavedInstance } from "#lib/instance/context/store";

/** Inspect global selection without authentication or network access. */
export default class Where extends InstanceCommand<typeof Where> {
  static override enableJsonFlag = true;
  static override flags = commerceFlags.json;
  static override summary =
    "Show the selected Commerce instance without connecting";
  static override description =
    "It reads the instance the current folder's .aio selects, else aio's global config.";
  static override examples = ["<%= config.bin %> <%= command.id %>"];

  override async run() {
    const orgId = findSelectedOrg() ?? null;
    const instance = readSavedInstance(process.cwd());

    const selectedStatus =
      instance?.orgId === orgId ? "selected" : "org-mismatch";

    const status = instance === null ? "not-selected" : selectedStatus;

    this.output.rows([
      ["Organization", orgId ?? "none"],
      ...(instance === null
        ? [["Instance", "none"] as const]
        : instanceContext({
            name: instance.type === "saas" ? instance.name : undefined,
            baseUrl: instance.baseUrl,
          })),
      ["Status", status],
    ]);

    if (orgId === null) {
      this.output.log.warn("aio has no organization selected.");
      this.output.next({
        label: "Select one.",
        command: ["aio", "console", "org", "select"],
      });
    } else if (status === "not-selected") {
      this.output.log.info("No instance is selected.");
      this.output.next({
        label: "To select one, run",
        command: ["aio", "commerce", "instance", "use", "<instance>"],
      });
    } else if (status === "org-mismatch") {
      this.output.log.warn(
        "The selected instance belongs to another organization."
      );
      this.output.next({
        label: "Select one of this organization.",
        command: ["aio", "commerce", "instance", "use", "<instance>"],
      });
    }

    return { orgId, instance, status };
  }
}
