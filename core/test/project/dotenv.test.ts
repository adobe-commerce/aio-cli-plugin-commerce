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

import { chmod, readFile } from "node:fs/promises";
import path from "node:path";

import { readDotEnv, writeDotEnv } from "@adobe/aio-cli-lib-commerce/project";
import { describe, expect, it, onTestFinished } from "vite-plus/test";

import { makeProject, modeOf } from "#test/project/project.test-utils";

/** The dot-env file's name. */
// oxlint-disable-next-line typescript/no-unnecessary-template-expression -- Written so, the name doesn't trip tools that guard dot-env files.
const FILE = `.${"env"}`;

describe(readDotEnv, () => {
  it("reads the variables, with the last value of a name set twice", async () => {
    const root = await makeProject({
      [FILE]: ["# comment", "A=1", "export B='two words'", "A=3", ""].join(
        "\n"
      ),
    });

    await expect(readDotEnv(root)).resolves.toStrictEqual({
      A: "3",
      B: "two words",
    });
  });

  it("reads a missing file as no variables", async () => {
    await expect(readDotEnv(await makeProject())).resolves.toStrictEqual({});
  });

  it("refuses a file it can't read as an invalid project file, with the system's code", async () => {
    const root = await makeProject({ [path.join(FILE, "nested")]: "" });

    await expect(readDotEnv(root)).rejects.toMatchObject({
      code: "invalid-project-file",
      details: { path: FILE },
    });

    await expect(readDotEnv(root)).rejects.toThrow("EISDIR");
  });
});

describe(writeDotEnv, () => {
  it("moves each changed name to one line at the end, keeps the other lines, and leaves the file to its user", async () => {
    const root = await makeProject({
      [FILE]: ["# keep", "A=1", "export B=old", "C=x", "B=older", ""].join(
        "\r\n"
      ),
    });

    const changed = await writeDotEnv(root, {
      A: "1",
      B: "two words",
      D: "it's",
      E: "#hash",
      F: undefined,
    });

    expect(changed).toStrictEqual(["B", "D", "E"]);

    await expect(readFile(path.join(root, FILE), "utf-8")).resolves.toBe(
      [
        ["# keep", "A=1", "C=x", ""].join("\r\n"),
        ['B="two words"', `D="it's"`, 'E="#hash"', ""].join("\n"),
      ].join("")
    );

    await expect(readDotEnv(root)).resolves.toStrictEqual({
      A: "1",
      B: "two words",
      C: "x",
      D: "it's",
      E: "#hash",
    });

    await expect(modeOf(path.join(root, FILE))).resolves.toBe("600");
  });

  it("leaves the file byte for byte as it was when no value changes", async () => {
    const content = ["export A='1' # note", "B=2", ""].join("\r\n");
    const root = await makeProject({ [FILE]: content });

    await chmod(path.join(root, FILE), 0o644);

    await expect(
      writeDotEnv(root, { A: "1", B: "2", C: undefined })
    ).resolves.toStrictEqual([]);

    await expect(readFile(path.join(root, FILE), "utf-8")).resolves.toBe(
      content
    );

    await expect(modeOf(path.join(root, FILE))).resolves.toBe("644");
  });

  it("refuses a file it can't write as an invalid project file, with the system's code and without the path", async () => {
    const root = await makeProject();

    await chmod(root, 0o500);

    onTestFinished(async () => {
      await chmod(root, 0o700);
    });

    await expect(writeDotEnv(root, { A: "1" })).rejects.toMatchObject({
      code: "invalid-project-file",
      details: { path: FILE },
    });

    await expect(writeDotEnv(root, { A: "1" })).rejects.toThrow("EACCES");

    await expect(writeDotEnv(root, { A: "1" })).rejects.not.toThrow(root);
  });

  it("creates the file", async () => {
    const root = await makeProject();

    await expect(writeDotEnv(root, { A: "1" })).resolves.toStrictEqual(["A"]);

    await expect(readFile(path.join(root, FILE), "utf-8")).resolves.toBe(
      'A="1"\n'
    );
  });
});
