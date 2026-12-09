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
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { readAioConfig } from "@adobe/aio-cli-lib-commerce/project";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { runHook } from "#test/utils/hook";

const instance = {
  orgId: "org@AdobeOrg",
  baseUrl: "https://na1.api.commerce.adobe.com/tenant-code",
  type: "saas",
  tenantId: "tenant-code",
  name: "test-instance",
  region: "NA",
  environment: "PRODUCTION",
};

describe("commerce:instance:bind", () => {
  let root = "";
  let file = "";

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "commerce-instance-hook-"));
    file = path.join(root, ".aio");
  });

  afterEach(() => {
    rmSync(root, { recursive: true });
  });

  it("binds the instance in the root's .aio as use saves it, with its name, region and environment from Commerce Cloud Manager, keeping the rest of the file", () => {
    writeFileSync(file, JSON.stringify({ project: { name: "app" } }));

    expect(
      runHook("commerce:instance:bind", {
        root,
        baseUrl: "https://na1.api.commerce.adobe.com/tenant-code/",
      })
    ).toStrictEqual({ results: [instance], errors: [] });

    expect(runHook("commerce:instance:resolve", { root })).toStrictEqual({
      results: [
        {
          ...instance,
          aliases: [],
          source: "local",
          saved: true,
          global: null,
        },
      ],
      errors: [],
    });

    expect(readAioConfig(root, "project.name")).toStrictEqual({
      source: "local",
      value: "app",
    });
  });

  it("clears the binding, so resolve finds no instance there", () => {
    writeFileSync(file, JSON.stringify({ commerce: { instance } }));

    expect(
      runHook("commerce:instance:bind", { root, baseUrl: null })
    ).toStrictEqual({ results: [null], errors: [] });

    expect(runHook("commerce:instance:resolve", { root })).toStrictEqual({
      results: [null],
      errors: [],
    });
  });

  it("creates no .aio when there is no binding to clear", () => {
    runHook("commerce:instance:bind", { root, baseUrl: null });

    expect(existsSync(file)).toBeFalsy();
  });

  it("refuses to overwrite a .aio that aio can't parse", () => {
    const content = ["commerce: [", "  instance"].join("\n");

    writeFileSync(file, content);

    expect(
      runHook("commerce:instance:bind", { root, baseUrl: instance.baseUrl })
    ).toStrictEqual({
      results: [],
      errors: [{ code: "invalid-project-file", exit: "failed" }],
    });

    expect(readFileSync(file, "utf-8")).toBe(content);
  });
});
