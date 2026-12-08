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

import { tmpdir } from "node:os";

import { readSelectedOrg, readToken } from "@adobe/aio-cli-lib-commerce";
import config from "@adobe/aio-lib-core-config";
import { describe, expect, it } from "vite-plus/test";

import {
  getInstance,
  readSavedInstance,
  setInstance,
} from "#lib/instance/context/store";

// The org read of a hook, which never starts a login.
const readOrg = async () =>
  await readSelectedOrg(
    async () => await readToken({ stderr: process.stderr, interactive: false })
  );

describe("global instance context", () => {
  it("persists the instance across config reloads", async () => {
    setInstance({
      orgId: "org@AdobeOrg",
      baseUrl: "https://store.example.com/path",
      type: "paas",
    });

    config.reload();

    await expect(getInstance(tmpdir(), readOrg)).resolves.toStrictEqual({
      orgId: "org@AdobeOrg",
      baseUrl: "https://store.example.com/path",
      type: "paas",
      source: "global",
    });
  });

  it.each([
    { baseUrl: "https://example.com" },
    // Saved before the instance type and the SaaS fields were saved.
    { orgId: "org@AdobeOrg", baseUrl: "https://example.com" },
    {
      orgId: "org@AdobeOrg",
      baseUrl: "https://na1.api.commerce.adobe.com/tenant-code",
      type: "saas",
    },
  ])(
    "rejects saved context with missing fields rather than selecting something else: %o",
    (saved) => {
      config.set("commerce.instance", saved);

      expect(() => readSavedInstance(tmpdir())).toThrow(
        expect.objectContaining({ code: "invalid-context" })
      );
    }
  );
});
