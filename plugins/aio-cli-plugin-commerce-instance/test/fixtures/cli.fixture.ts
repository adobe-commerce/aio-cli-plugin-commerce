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

import { appendFileSync } from "node:fs";
import { mock } from "node:test";
import { fileURLToPath } from "node:url";

import { Errors } from "@oclif/core";
import type { Command } from "@oclif/core";
import { flush } from "@oclif/core/flush";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";

import Create from "#commands/create/index";
import Delete from "#commands/delete/index";
import Doctor from "#commands/doctor/index";
import Get from "#commands/get/index";
import Graphql from "#commands/graphql/index";
import Http from "#commands/http/index";
import List from "#commands/list/index";
import Metadata from "#commands/metadata/index";
import Open from "#commands/open/index";
import Use from "#commands/use/index";
import Where from "#commands/where/index";
import pjson from "#package.json" with { type: "json" };
import {
  commerceCloudManagerHandlers,
  tenant,
} from "#test/fixtures/commerce-cloud-manager.fixture";
import { fixtureHandlers } from "#test/fixtures/http.fixture";

const server = setupServer(...commerceCloudManagerHandlers);

const started = Date.now();

const clockTicks = new Set<NodeJS.Immediate>();

if (process.env.TEST_CLOCK === "true") {
  mock.timers.enable({
    apis: ["Date", "setTimeout", "setInterval"],
    now: started,
  });

  server.events.on("request:end", () => {
    const tick = setImmediate(() => {
      clockTicks.delete(tick);

      mock.timers.tick(5000);
    });

    clockTicks.add(tick);
  });
}

let deleted = false;

server.use(
  http.get("https://shop.example.com/rest/all/V1/store/storeConfigs", () =>
    HttpResponse.json([{ id: 1 }])
  ),
  http.post("https://shop.example.com/graphql", () =>
    HttpResponse.json({ data: { __typename: "Query" } })
  ),
  http.post(
    "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org",
    () =>
      HttpResponse.json({ ...tenant, state: "IN_PROGRESS", serviceURLs: {} })
  ),
  http.delete("https://ccm.api.commerce.adobe.com/api/v1/tenants/:id", () => {
    deleted = true;

    return new HttpResponse(null, { status: 204 });
  })
);

if (process.env.TEST_SCENARIO === "delete-wait") {
  server.use(
    http.get(
      "https://ccm.api.commerce.adobe.com/api/v1/tenants/:id/owner/:org",
      () =>
        deleted
          ? new HttpResponse(null, { status: 404 })
          : HttpResponse.json(tenant)
    )
  );
}

if (process.env.TEST_SCENARIO === "forbidden") {
  server.use(
    http.get(
      "https://ccm.api.commerce.adobe.com/api/v1/tenants/owner/:org",
      () => new HttpResponse(null, { status: 403 })
    )
  );
}

if (
  ["pending", "interrupt", "default-timeout"].includes(
    process.env.TEST_SCENARIO ?? ""
  )
) {
  let reads = 0;

  server.use(
    http.get(
      "https://ccm.api.commerce.adobe.com/api/v1/tenants/:id/owner/:org",
      () => {
        reads += 1;

        if (process.env.TEST_SCENARIO === "interrupt" && reads === 2) {
          setImmediate(() => {
            process.kill(process.pid, "SIGINT");
          });
        }

        const ready =
          process.env.TEST_SCENARIO === "default-timeout" &&
          Date.now() >= started + 360_000;

        return HttpResponse.json({
          ...tenant,
          state: ready ? "READY" : "IN_PROGRESS",
        });
      }
    )
  );
}

if (process.env.TEST_EXPECT_TOKEN !== undefined) {
  server.use(
    http.get(
      "https://shop.example.com/rest/all/V1/store/storeConfigs",
      ({ request }) =>
        HttpResponse.json({
          authenticated:
            request.headers.get("authorization") ===
            `Bearer ${process.env.TEST_EXPECT_TOKEN}`,
        })
    )
  );
}

server.use(...fixtureHandlers());

const requestLog = process.env.TEST_REQUEST_LOG;

if (requestLog !== undefined) {
  server.events.on("request:start", ({ request }) => {
    appendFileSync(requestLog, `${request.method} ${request.url}\n`);
  });
}

server.listen({ onUnhandledRequest: "error" });

const commands = new Map<string, Command.Class>([
  ["create", Create],
  ["delete", Delete],
  ["doctor", Doctor],
  ["get", Get],
  ["graphql", Graphql],
  ["http", Http],
  ["list", List],
  ["metadata", Metadata],
  ["open", Open],
  ["use", Use],
  ["where", Where],
]);

const command = commands.get(process.argv[2] ?? "");

if (command === undefined) {
  throw new Error("Unknown fixture command");
}

try {
  const root = fileURLToPath(new URL("../../", import.meta.url));

  // Ends like aio's bin/run (aio-cli 11.2.0), which passes the command's result to flush.
  await command
    .run(process.argv.slice(3), {
      root,
      pjson: {
        ...pjson,
        oclif: {
          ...pjson.oclif,
          // Load only this command: without this, Config.load imports every command under
          // dist/commands to build its index, which is slow.
          commands: undefined,
          topicSeparator: " ",
        },
      },
    })
    .then(flush);
} catch (error) {
  if (error instanceof Errors.CLIError) {
    process.exitCode = error.oclif.exit ?? 1;

    // As oclif's handle in aio's bin/run: an exit error was already reported by the command.
    if (!(error instanceof Errors.ExitError)) {
      process.stderr.write(`${error.message}\n`);
    }
  } else {
    throw error;
  }
} finally {
  server.close();

  for (const tick of clockTicks) {
    clearImmediate(tick);
  }

  mock.timers.reset();
}
