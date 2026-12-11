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
import { readAioConfig } from "@adobe/aio-cli-lib-commerce/project";
import { Flags } from "@oclif/core";

/** Reads aio's config of the project at `--root`, which loads the project's dot-env file. */
export class ReadProject extends CommerceCommand<typeof ReadProject> {
  static override id = "read-project";
  static override flags = { root: Flags.string({ required: true }) };

  override async run() {
    readAioConfig(this.flags.root, "app.name");
  }
}
