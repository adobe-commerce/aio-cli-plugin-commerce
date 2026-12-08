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

import config from "@adobe/aio-lib-core-config";
import { describe, expect, it } from "vite-plus/test";

import { runCli } from "#test/utils/cli";

describe("aio session", () => {
  it.each([
    {
      env: "prod",
      host: "ccm.api.commerce.adobe.com",
      apiKey: "aio-cli-console-auth",
    },
    {
      env: "stage",
      host: "ccm-stage.api.commerce.adobe.com",
      apiKey: "aio-cli-console-auth-stage",
    },
  ])(
    "sends the login's token and the $env API key to Commerce Cloud Manager",
    ({ env, host, apiKey }) => {
      config.set("ims.contexts.cli.env", env);

      expect(
        runCli("list", [], {
          env: { AIO_CLI_ENV: env },
          routes: [
            {
              method: "get",
              url: `https://${host}/api/v1/tenants/owner/:org`,
              requestHeaders: {
                authorization: "Bearer test-user-token",
                "x-api-key": apiKey,
              },
              responses: [{ status: 200, text: '{"tenants":[]}' }],
            },
          ],
        })
      ).toMatchObject({ code: 0, output: { instances: [] } });
    }
  );
});
