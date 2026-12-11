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

import { withHiddenOptions } from "@adobe/aio-cli-lib-commerce";
import { Flags } from "@oclif/core";
import { describe, expect, it } from "vite-plus/test";

import { matchOptions } from "#input";

describe(matchOptions, () => {
  it("takes a hidden option in any case, and rejects an unknown value with only the visible options allowed", () => {
    const flags = {
      status: withHiddenOptions(
        Flags.string({ options: ["installed", "associated"], multiple: true }),
        ["upgrade-failed"]
      ),
    };

    expect(
      matchOptions({ status: ["Upgrade-Failed", "installed", "gone"] }, flags)
    ).toStrictEqual({
      values: { status: ["upgrade-failed", "installed", "gone"] },
      invalid: [
        {
          input: "status",
          value: "gone",
          allowed: ["installed", "associated"],
        },
      ],
    });
  });
});
