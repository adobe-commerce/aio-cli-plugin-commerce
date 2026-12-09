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

import { makeProject, modeOf } from "#test/utils/project";

/** The dot-env file's name. */
const FILE = ".env";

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
  it("updates a changed name on its own line with its comments, adds a new name at the end, and leaves the file to its user", async () => {
    const root = await makeProject({
      [FILE]: [
        "# keep",
        "A=1",
        "# reload on change",
        "AIO_RELOAD=old # set by sync",
        "C=x",
        "",
      ].join("\n"),
    });

    const changed = await writeDotEnv(root, {
      A: "1",
      AIO_RELOAD: "new",
      D: "two words",
      F: undefined,
    });

    expect(changed).toStrictEqual(["AIO_RELOAD", "D"]);

    await expect(readFile(path.join(root, FILE), "utf-8")).resolves.toBe(
      [
        "# keep",
        "A=1",
        "# reload on change",
        "AIO_RELOAD=new # set by sync",
        "C=x",
        'D="two words"',
        "",
      ].join("\n")
    );

    await expect(readDotEnv(root)).resolves.toStrictEqual({
      A: "1",
      AIO_RELOAD: "new",
      C: "x",
      D: "two words",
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
