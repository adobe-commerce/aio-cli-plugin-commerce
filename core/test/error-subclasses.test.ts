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

import { describe, expect, it, vi } from "vite-plus/test";

import { CommandError } from "#errors";

/** A plugin's own subclass with a brand, built on a given copy of CommandError. */
const thingMissingError = (Base: typeof CommandError) =>
  class ThingMissingError extends Base {
    static override readonly [Base.brandKey] = Symbol.for(
      "test/ThingMissingError"
    );

    override readonly name = "ThingMissingError";
  };

describe("command error subclasses", () => {
  it("recognizes a subclass by the brand it declares, from another copy of this package", async () => {
    vi.resetModules();

    const other = await import("#errors");

    const ThingMissingError = thingMissingError(CommandError);
    const OtherThingMissingError = thingMissingError(other.CommandError);
    const fields = { code: "thing-missing", message: "No thing t-1." };

    expect(new OtherThingMissingError(fields)).toBeInstanceOf(
      ThingMissingError
    );

    expect(new other.CommandError(fields)).not.toBeInstanceOf(
      ThingMissingError
    );
  });
});
