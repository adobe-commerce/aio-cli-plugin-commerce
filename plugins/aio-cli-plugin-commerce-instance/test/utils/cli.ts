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

import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { FixtureRoute } from "#test/fixtures/http.fixture";

export interface Step {
  command: string;
  args: string[];
  scenario?: string;
  json?: boolean;
  clock?: boolean;
  routes?: FixtureRoute[];
  env?: Record<string, string>;
  files?: Record<string, string>;
}

export interface Scenario {
  name: string;
  steps: Step[];
  prepare?: () => void;
  local?: boolean;
  expected: object;
}

const fixture = fileURLToPath(
  new URL("../fixtures/cli.fixture.ts", import.meta.url)
);

const mutationPattern = /^(?:POST|PUT|PATCH|DELETE) /gmu;

/** Run actual commands in fresh processes with isolated config and intercepted HTTP. */
export const runScenario = (scenario: Omit<Scenario, "expected" | "name">) => {
  const directory = mkdtempSync(path.join(tmpdir(), "commerce-cli-test-"));
  const requestFile = path.join(directory, "requests");

  const files = new Set<string>();

  writeFileSync(requestFile, "");

  try {
    scenario.prepare?.();

    if (scenario.local === true) {
      writeFileSync(
        path.join(directory, ".aio"),
        JSON.stringify({
          console: { org: { id: 67_890, code: "local@AdobeOrg" } },
          commerce: {
            instance: {
              orgId: "local@AdobeOrg",
              baseUrl: "https://local.example.com",
              type: "paas",
            },
          },
        })
      );
    }

    const configFile = String(process.env.AIO_CONFIG_FILE);
    const before = readFileSync(configFile, "utf-8");

    let actual;

    for (const step of scenario.steps) {
      for (const [name, content] of Object.entries(step.files ?? {})) {
        if (path.basename(name) !== name) {
          throw new Error(
            "Fixture files must be directly inside the temporary directory"
          );
        }

        const file = path.join(directory, name);

        writeFileSync(file, content);

        files.add(file);
      }

      const result = spawnSync(
        process.execPath,
        [
          fixture,
          step.command,
          ...step.args,
          ...(step.json === false ? [] : ["--json"]),
        ],
        {
          cwd: directory,
          env: {
            ...process.env,
            NODE_NO_WARNINGS: "1",
            TEST_REQUEST_LOG: requestFile,
            TEST_SCENARIO: step.scenario,
            TEST_CLOCK: step.clock === true ? "true" : undefined,
            TEST_ROUTES: JSON.stringify(step.routes ?? []),
            ...step.env,
          },
          encoding: "utf-8",
          timeout: 15_000,
        }
      );

      const output: unknown =
        step.json === false || result.stdout.trim() === ""
          ? null
          : JSON.parse(result.stdout);

      const requests = readFileSync(requestFile, "utf-8");

      actual = {
        code: result.status,
        output,
        stdout: result.stdout,
        stderr: result.stderr,
        requests,
        mutations: requests.match(mutationPattern)?.length ?? 0,
        configChanged: readFileSync(configFile, "utf-8") !== before,
      };
    }

    if (actual === undefined) {
      throw new Error("A CLI scenario must contain a step");
    }

    return actual;
  } finally {
    for (const file of files) {
      rmSync(file);
    }

    rmSync(requestFile, { force: true });

    rmSync(path.join(directory, ".aio"), { force: true });

    rmdirSync(directory);
  }
};

/** Invoke one command using the same isolation as multi-step command scenarios. */
export const runCli = (
  command: string,
  args: string[],
  options: Omit<Step, "command" | "args"> = {}
) => runScenario({ steps: [{ command, args, ...options }] });
