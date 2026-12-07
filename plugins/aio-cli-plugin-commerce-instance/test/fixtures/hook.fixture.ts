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

import { fileURLToPath } from "node:url";

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { Config } from "@oclif/core";
import { setupServer } from "msw/node";
import * as v from "valibot";

import pjson from "#package.json" with { type: "json" };
import { commerceCloudManagerHandlers } from "#test/fixtures/commerce-cloud-manager.fixture";

const [hook = "", options = "{}"] = process.argv.slice(2);

const server = setupServer(...commerceCloudManagerHandlers);

server.listen({ onUnhandledRequest: "error" });

// Runs the hooks from their source, which Node runs as it is.
const config = await Config.load({
  root: fileURLToPath(new URL("../../", import.meta.url)),
  pjson: {
    ...pjson,
    oclif: {
      ...pjson.oclif,
      commands: undefined,
      hooks: {
        "commerce:instance:bind": "./source/hooks/bind.ts",
        "commerce:instance:resolve": "./source/hooks/resolve.ts",
      },
      topicSeparator: " ",
    },
  },
});

const { successes, failures } = await config.runHook(
  hook,
  v.parse(v.record(v.string(), v.unknown()), JSON.parse(options))
);

process.stdout.write(
  JSON.stringify({
    results: successes.map(({ result }: { result: unknown }) => result ?? null),
    errors: failures.map(({ error }) =>
      error instanceof CommandError
        ? { code: error.code, exit: error.exit }
        : { message: error.message }
    ),
  })
);

server.close();
