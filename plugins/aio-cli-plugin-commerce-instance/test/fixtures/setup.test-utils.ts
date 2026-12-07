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

import { mkdtempSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import config from "@adobe/aio-lib-core-config";
import { afterAll, beforeEach, vi } from "vite-plus/test";

const directory = mkdtempSync(path.join(tmpdir(), "commerce-instance-test-"));
const configFile = path.join(directory, "aio");

for (const key of Object.keys(process.env)) {
  if (key.startsWith("AIO_")) {
    vi.stubEnv(key, undefined);
  }
}

vi.stubEnv("AIO_CONFIG_FILE", configFile);

vi.stubEnv("XDG_CONFIG_HOME", directory);

vi.stubEnv("HOME", directory);

beforeEach(() => {
  writeFileSync(
    configFile,
    JSON.stringify({
      console: { org: { id: 12_345, code: "org@AdobeOrg", name: "Test org" } },
      ims: {
        contexts: {
          cli: {
            env: "prod",
            access_token: {
              token: "test-user-token",
              expiry: Date.now() + 3_600_000,
            },
          },
        },
      },
    })
  );

  config.reload();
});

afterAll(() => {
  rmSync(configFile, { force: true });

  rmdirSync(directory);

  vi.unstubAllEnvs();
});
