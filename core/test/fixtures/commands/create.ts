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
  CommerceCommand,
  withHiddenOptions,
} from "@adobe/aio-cli-lib-commerce";
import { text } from "@clack/prompts";
import { Args, Flags } from "@oclif/core";

const REGIONS = ["eu", "na"];

/** Checks every input at once, then asks for the name and region the flags don't give. */
export class Create extends CommerceCommand<typeof Create> {
  static override id = "create";
  static override enableJsonFlag = true;
  static override args = { target: Args.string() };
  static override flags = {
    name: Flags.string(),
    region: Flags.string(),
    label: Flags.string({ multiple: true }),
    size: Flags.option({ options: ["small", "large"] as const })(),
    colors: Flags.option({
      options: ["red", "blue"] as const,
      multiple: true,
      delimiter: ",",
    })(),
    status: withHiddenOptions(
      Flags.string({ options: ["open"], multiple: true }),
      ["closed"]
    ),
  };

  override async run() {
    const { args, flags, input, output } = this;

    input.require(
      {
        target: args.target,
        name: flags.name,
        region: flags.region,
        label: flags.label,
      },
      flags.region === undefined || REGIONS.includes(flags.region)
        ? []
        : [{ input: "region", value: flags.region, allowed: REGIONS }],
      [{ label: "See the regions", command: ["aio", "regions"] }]
    );

    const name =
      flags.name ??
      (await input.ask(
        "name",
        async (io) => await text({ ...io, message: "Name" })
      ));

    const region =
      flags.region ??
      (await input.ask(
        "region",
        async (io) => await text({ ...io, message: "Region" })
      ));

    output.print(`${name} ${region}`);

    // A flag with hidden options keeps its type, so the command reads it without a cast.
    const status: string[] | undefined = flags.status;

    return { name, region, size: flags.size, colors: flags.colors, status };
  }
}
