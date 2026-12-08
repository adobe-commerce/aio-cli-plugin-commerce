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

import { Parser } from "@oclif/core";
import { describe, expect, it } from "vite-plus/test";

import Alias from "#commands/alias/index";
import Create from "#commands/create/index";
import CreateOptions from "#commands/create/options/index";
import Delete from "#commands/delete/index";
import Doctor from "#commands/doctor/index";
import Info from "#commands/info/index";
import List from "#commands/list/index";
import Open from "#commands/open/index";
import Use from "#commands/use/index";
import Where from "#commands/where/index";

const commands = [
  Alias,
  Create,
  CreateOptions,
  Delete,
  Doctor,
  Info,
  List,
  Open,
  Use,
  Where,
];

const prefix = "<%= config.bin %> <%= command.id %>";

const examples = commands.flatMap((command) =>
  command.examples.map((example) => ({ command, example }))
);

describe("help examples", () => {
  it.each(examples)("$example parses", async ({ command, example }) => {
    // A placeholder stands for any value, such as an instance's base URL.
    const argv = example
      .slice(prefix.length)
      .split(/\s+/u)
      .filter((word) => word !== "" && word !== "\\")
      .map((word) =>
        /^<[A-Z_]+>$/u.test(word)
          ? "https://na1.api.commerce.adobe.com/tenant-code"
          : word
      );

    await expect(
      Parser.parse(argv, {
        flags: { ...command.baseFlags, ...command.flags },
        args: command.args,
        strict: true,
      })
    ).resolves.toHaveProperty("raw");
  });
});
