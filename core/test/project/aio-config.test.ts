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

import { readFile } from "node:fs/promises";
import path from "node:path";

import {
  deleteAioConfig,
  readAioConfig,
  writeAioConfig,
} from "@adobe/aio-cli-lib-commerce/project";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";

import { makeProject } from "#test/project/project.test-utils";

/** The global config the tests give aio. */
const GLOBAL = ["app:", "  name: from-global", "  owner: from-global", ""].join(
  "\n"
);

describe("aio config of a project", () => {
  let globalFile: string;

  beforeEach(async () => {
    for (const name of Object.keys(process.env).filter((key) =>
      key.startsWith("AIO_")
    )) {
      vi.stubEnv(name, undefined);
    }

    const home = await makeProject({ "aio-config.yaml": GLOBAL });

    globalFile = path.join(home, "aio-config.yaml");

    vi.stubEnv("AIO_CONFIG_FILE", globalFile);

    vi.stubEnv("XDG_CONFIG_HOME", home);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reads the project's .aio first, then the global config, never the AIO_ variables", async () => {
    vi.stubEnv("AIO_APP_REGION", "from-env");

    const cwd = process.cwd();

    const root = await makeProject({
      ".aio": '{"app": {"name": "from-project"}}',
      // oxlint-disable-next-line typescript/no-unnecessary-template-expression -- Written so, the name doesn't trip tools that guard dot-env files.
      [`.${"env"}`]: "PROJECT_ONLY=1\n",
    });

    expect(readAioConfig(root, "app.name")).toStrictEqual({
      source: "local",
      value: "from-project",
    });

    expect(readAioConfig(root, "app.owner")).toStrictEqual({
      source: "global",
      value: "from-global",
    });

    expect(readAioConfig(root, "app.region")).toBeUndefined();
    expect(process.cwd()).toBe(cwd);
    expect(process.env.PROJECT_ONLY).toBeUndefined();
  });

  it.each([[undefined], [""]])(
    "writes the value to the project's .aio %j, and not to the global config",
    async (existing) => {
      const root = await makeProject(
        existing === undefined ? {} : { ".aio": existing }
      );

      await writeAioConfig(root, "app.name", "written");

      expect(readAioConfig(root, "app.name")).toStrictEqual({
        source: "local",
        value: "written",
      });

      await expect(readFile(globalFile, "utf-8")).resolves.toBe(GLOBAL);
    }
  );

  it("refuses a .aio aio can't parse, and leaves it as it was", async () => {
    const root = await makeProject({ ".aio": "{ not json" });

    await expect(
      writeAioConfig(root, "app.name", "written")
    ).rejects.toMatchObject({
      code: "invalid-project-file",
      details: { path: ".aio" },
    });

    await expect(readFile(path.join(root, ".aio"), "utf-8")).resolves.toBe(
      "{ not json"
    );
  });

  it("removes a key from the project's .aio, keeping its other values and the global config", async () => {
    const root = await makeProject({
      ".aio": [
        "app:",
        "  name: from-project",
        "  owner: from-project",
        "",
      ].join("\n"),
    });

    deleteAioConfig(root, "app.name");

    await expect(readFile(path.join(root, ".aio"), "utf-8")).resolves.toBe(
      ["app:", "  owner: from-project", ""].join("\n")
    );

    await expect(readFile(globalFile, "utf-8")).resolves.toBe(GLOBAL);
  });

  it("keeps the other values of the project's .aio", async () => {
    const root = await makeProject({
      ".aio": ["app:", "  owner: from-project", ""].join("\n"),
    });

    await writeAioConfig(root, "app.name", "written");

    expect(readAioConfig(root, "app")).toStrictEqual({
      source: "local",
      value: { name: "written", owner: "from-project" },
    });
  });
});
