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
  createCommandRunner,
  createTempAioConfig,
} from "@adobe/aio-cli-lib-commerce/testing";
import aioConfig from "@adobe/aio-lib-core-config";
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test";

import { Leak } from "#test/fixtures/commands/leak";
import { ReadProject } from "#test/fixtures/commands/read-project";
import { makeProject } from "#test/utils/project";

describe("the test helpers", () => {
  const runCommand = createCommandRunner({
    root: new URL("../..", import.meta.url),
  });

  it("fail a run that writes to the process's streams or the console, with each write", async () => {
    await expect(runCommand(Leak)).rejects.toThrow(
      /console-line[\s\S]*stderr-line/u
    );
  });

  it("put back the environment after aio's config loads a project's dot-env file", async () => {
    vi.stubEnv("AIO_CLI_ENV", "stage");

    onTestFinished(() => {
      vi.unstubAllEnvs();
    });

    const { env } = process;
    const home = env.HOME;
    const cwd = process.cwd();
    const root = await makeProject({ ".env": "PROJECT_ONLY=1\n" });
    const aio = await createTempAioConfig();

    process.chdir(root);

    try {
      aioConfig.reload();
    } finally {
      process.chdir(cwd);
    }

    expect(process.env.PROJECT_ONLY).toBe("1");

    await aio.cleanup();

    expect(process.env).toBe(env);
    expect(env).not.toHaveProperty("PROJECT_ONLY");
    expect(env).toMatchObject({ AIO_CLI_ENV: "stage", HOME: home });
  });

  it("save the workspace selection next to the organization, also after a write", async () => {
    const aio = await createTempAioConfig({
      org: { code: "org-1@AdobeOrg" },
      workspace: { projectId: "project-1", id: "ws-1", name: "Stage" },
    });

    onTestFinished(aio.cleanup);

    await aio.write({ other: true });

    expect(aioConfig.get("console", "global")).toStrictEqual({
      org: { code: "org-1@AdobeOrg" },
      project: { id: "project-1" },
      workspace: { id: "ws-1", name: "Stage" },
    });
  });

  it("undo a stub made after a run that loaded a project's dot-env file", async () => {
    const aio = await createTempAioConfig();

    onTestFinished(aio.cleanup);

    const root = await makeProject({ ".env": "PROJECT_ONLY=1\n" });

    await runCommand(ReadProject, ["--root", root]);

    vi.stubEnv("AIO_CLI_ENV", "stage");
    vi.unstubAllEnvs();

    expect(process.env.AIO_CLI_ENV).toBeUndefined();
  });
});
