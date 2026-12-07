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
import { text } from "@clack/prompts";
import { Flags } from "@oclif/core";

/** Asks for each missing input, after checking that it can ask for all of them. */
export class Create extends CommerceCommand<typeof Create> {
  static override id = "create";
  static override enableJsonFlag = true;
  static override flags = {
    name: Flags.string(),
    region: Flags.string(),
  };

  override async run() {
    const { flags, output } = this;

    output.requireInputs({ name: flags.name, region: flags.region });

    const name =
      flags.name ??
      (await output.ask(
        "name",
        async (io) => await text({ ...io, message: "Name" })
      ));

    const region =
      flags.region ??
      (await output.ask(
        "region",
        async (io) => await text({ ...io, message: "Region" })
      ));

    output.print(`${name} ${region}`);

    return { name, region };
  }
}
