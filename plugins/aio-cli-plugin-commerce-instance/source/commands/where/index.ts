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
import config from "@adobe/aio-lib-core-config";
import * as v from "valibot";

import { InstanceCommand } from "#lib/instance/command";
import { readSavedInstance } from "#lib/instance/context/store";
import { deriveEndpoints } from "#lib/instance/context/url";
import { nextStep } from "#lib/instance/next";

/** Inspect global selection without authentication or network access. */
export default class Where extends InstanceCommand<typeof Where> {
  static override enableJsonFlag = true;
  static override flags = commerceFlags.json;
  static override summary =
    "Show the selected Commerce instance without connecting";
  static override description =
    "It reads the .aio binding of the current folder, else aio's global config.";
  static override examples = ["<%= config.bin %> <%= command.id %>"];

  override async run() {
    const org = v.safeParse(
      v.string(),
      config.get("console.org.code", "global")
    );

    const orgId = org.success ? org.output : null;
    const instance = readSavedInstance(process.cwd());

    const selectedStatus =
      instance?.orgId === orgId ? "selected" : "org-mismatch";

    const status = instance === null ? "not-selected" : selectedStatus;
    const endpoints = instance ? deriveEndpoints(instance.baseUrl) : null;

    this.output.rows([
      ["Organization", orgId ?? "none"],
      ["Instance", instance?.baseUrl ?? "none"],
      ["Status", status],
      ...(endpoints === null
        ? []
        : ([
            ["REST", endpoints.rest],
            ["GraphQL", endpoints.graphQL],
          ] as const)),
    ]);

    if (orgId === null) {
      this.output.log.warn(
        `aio has no organization selected. ${nextStep("Select one.", ["console", "org", "select"])}`
      );
    } else if (status === "not-selected") {
      this.output.log.info(
        `No instance is selected. ${nextStep("Select one.", ["commerce", "instance", "use"])}`
      );
    } else if (status === "org-mismatch") {
      this.output.log.warn(
        `The selected instance belongs to another organization. ${nextStep("Select one of this organization.", ["commerce", "instance", "use"])}`
      );
    }

    return { orgId, instance, status, endpoints };
  }
}
