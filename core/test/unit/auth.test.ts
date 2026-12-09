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
  getExperienceCloudHost,
  loginHeaders,
} from "@adobe/aio-cli-lib-commerce";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

describe("aio's CLI environment", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    ["prod", "aio-cli-console-auth", "experience.adobe.com"],
    ["stage", "aio-cli-console-auth-stage", "experience-stage.adobe.com"],
  ])(
    "picks the API key of aio's login and the Experience Cloud host in %s",
    (env, apiKey, host) => {
      vi.stubEnv("AIO_CLI_ENV", env);

      expect([loginHeaders("token-1"), getExperienceCloudHost()]).toStrictEqual(
        [{ Authorization: "Bearer token-1", "x-api-key": apiKey }, host]
      );
    }
  );
});
