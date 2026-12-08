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
import { beforeEach, describe, expect, it } from "vite-plus/test";

import { runCli } from "#test/utils/cli";

const prod = "https://na1.api.commerce.adobe.com/tenant-code";

const savedAliases = () => {
  config.reload();

  return config.get("commerce.aliases.org@AdobeOrg", "global");
};

describe("alias command", () => {
  beforeEach(() => {
    // `old.staging` was saved before aliases were kept per organization.
    config.set("commerce.aliases", {
      "org@AdobeOrg": { prod },
      "old.staging": "https://na1.api.commerce.adobe.com/staging-code",
    });
  });

  it("lists this organization's aliases by name without a request", () => {
    const shop = "https://shop.example.com";

    config.set("commerce.aliases.org@AdobeOrg", { prod, live: shop });

    expect(runCli("alias", [])).toMatchObject({
      code: 0,
      output: {
        aliases: [
          { name: "live", baseUrl: shop },
          { name: "prod", baseUrl: prod },
        ],
      },
      requests: "",
    });

    const { code, stdout } = runCli("alias", [], { json: false });

    expect(code).toBe(0);

    expect(stdout).toContain("live");

    expect(stdout).toContain(shop);
  });

  it("succeeds without aliases, pointing to the command that adds one", () => {
    config.set("commerce.aliases.org@AdobeOrg", {});

    expect(runCli("alias", [])).toMatchObject({
      code: 0,
      output: { aliases: [] },
    });

    const { code, stderr } = runCli("alias", [], { json: false });

    expect(code).toBe(0);

    expect(stderr).toContain("aio commerce instance alias <instance> <name>");
  });

  it("names the instance of another alias without a request or a selection", () => {
    expect(runCli("alias", ["prod", "live"])).toMatchObject({
      code: 0,
      output: { outcome: "created", alias: "live", baseUrl: prod },
      requests: "",
    });

    expect(savedAliases()).toStrictEqual({ prod, live: prod });

    expect(config.get("commerce.instance", "global")).toBeUndefined();
  });

  it("moves an alias to another instance", () => {
    expect(
      runCli("alias", ["https://shop.example.com/", "prod"])
    ).toMatchObject({
      code: 0,
      output: { outcome: "updated", previous: prod },
    });

    expect(savedAliases()).toStrictEqual({ prod: "https://shop.example.com" });
  });

  it("removes an alias", () => {
    expect(runCli("alias", ["prod", "--remove"])).toMatchObject({
      code: 0,
      output: { outcome: "removed", baseUrl: prod },
    });

    expect(savedAliases()).toBeUndefined();
  });

  it.each([
    { args: ["prod", "a/b"], code: "invalid-input" },
    { args: ["prod", "live", "--remove"], code: "invalid-usage" },
    { args: ["--remove"], code: "invalid-usage" },
    { args: ["old.staging", "live"], code: "invalid-instance" },
  ])("refuses $args with $code", ({ args, code }) => {
    expect(runCli("alias", args)).toMatchObject({
      code: 2,
      output: { error: { code } },
      configChanged: false,
    });
  });

  it("refuses an alias of another organization, naming that organization", () => {
    config.set("console.org.code", "other@AdobeOrg");

    expect(runCli("alias", ["prod", "live"])).toMatchObject({
      code: 1,
      output: {
        error: {
          code: "alias-org-mismatch",
          details: { alias: "prod", orgId: "org@AdobeOrg" },
        },
      },
      configChanged: false,
    });
  });

  it.each([
    ["prod", "live", "--dry-run"],
    ["prod", "--remove", "--dry-run"],
  ])("changes nothing with %j", (...args) => {
    expect(runCli("alias", args)).toMatchObject({
      code: 0,
      output: { dryRun: true },
      configChanged: false,
    });
  });
});
