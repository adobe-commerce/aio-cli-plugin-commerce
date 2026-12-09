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

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import config from "@adobe/aio-lib-core-config";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";

import { runHook } from "#test/utils/hook";

const globalInstance = {
  orgId: "org@AdobeOrg",
  baseUrl: "https://na1.api.commerce.adobe.com/global-tenant",
  type: "saas",
  tenantId: "global-tenant",
  name: "global-instance",
  region: "na1",
  environment: "prod",
};

const instanceVariables = {
  AIO_COMMERCE_INSTANCE_ORGID: "env@AdobeOrg",
  AIO_COMMERCE_INSTANCE_BASEURL: "https://env.example.com",
  AIO_COMMERCE_INSTANCE_TYPE: "paas",
};

describe("commerce:instance:resolve", () => {
  let root = "";

  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), "commerce-instance-hook-"));
  });

  afterEach(() => {
    rmSync(root, { recursive: true });
  });

  const bindLocally = (instance: Record<string, string>) => {
    writeFileSync(
      path.join(root, ".aio"),
      JSON.stringify({ commerce: { instance } })
    );
  };

  it.each([
    {
      selector: "https://eu1-stage.api.commerce.adobe.com/picked/",
      baseUrl: "https://eu1-stage.api.commerce.adobe.com/picked",
      tenantId: "picked",
      named: {},
    },
    {
      selector: "https://na1.api.commerce.adobe.com/tenant-code",
      baseUrl: "https://na1.api.commerce.adobe.com/tenant-code",
      tenantId: "tenant-code",
      named: { name: "test-instance" },
    },
    {
      selector: "tenant-code",
      baseUrl: "https://na1.api.commerce.adobe.com/tenant-code",
      tenantId: "tenant-code",
      named: { name: "test-instance" },
    },
  ])(
    "returns the instance $selector names over the saved ones, with its name in Commerce Cloud Manager and the global one next to it",
    ({ selector, baseUrl, tenantId, named }) => {
      config.set("commerce.instance", globalInstance);

      bindLocally({
        orgId: "org@AdobeOrg",
        baseUrl: "https://shop.example.com",
        type: "paas",
      });

      expect(
        runHook("commerce:instance:resolve", { root, selector })
      ).toStrictEqual({
        results: [
          {
            orgId: "org@AdobeOrg",
            baseUrl,
            type: "saas",
            tenantId,
            aliases: [],
            source: "selector",
            saved: false,
            global: globalInstance,
            ...named,
          },
        ],
        errors: [],
      });
    }
  );

  it("returns the instance a SaaS URL names without a name when looking the name up fails", () => {
    config.delete("ims.contexts.cli");

    const selector = "https://na1.api.commerce.adobe.com/tenant-code";

    expect(
      runHook("commerce:instance:resolve", { root, selector })
    ).toStrictEqual({
      results: [
        {
          orgId: "org@AdobeOrg",
          baseUrl: selector,
          type: "saas",
          tenantId: "tenant-code",
          aliases: [],
          source: "selector",
          saved: false,
          global: null,
        },
      ],
      errors: [],
    });
  });

  it("returns the instance an alias names in the organization aio is logged in to", () => {
    config.set("commerce.aliases", {
      "org@AdobeOrg": {
        picked: "https://eu1-stage.api.commerce.adobe.com/picked",
      },
      "other@AdobeOrg": {
        picked: "https://na1.api.commerce.adobe.com/other-picked",
      },
    });

    expect(
      runHook("commerce:instance:resolve", { root, selector: "picked" })
    ).toMatchObject({
      results: [
        {
          baseUrl: "https://eu1-stage.api.commerce.adobe.com/picked",
          aliases: ["picked"],
          source: "selector",
        },
      ],
      errors: [],
    });

    config.set("console.org.code", "other@AdobeOrg");

    expect(
      runHook("commerce:instance:resolve", { root, selector: "picked" })
    ).toMatchObject({
      results: [
        {
          orgId: "other@AdobeOrg",
          baseUrl: "https://na1.api.commerce.adobe.com/other-picked",
        },
      ],
      errors: [],
    });
  });

  it.each([
    { saving: "the root's .aio", selector: "https://shop.example.com/" },
    { saving: "the global selection", selector: globalInstance.baseUrl },
    { saving: "an alias", selector: "https://aliased.example.com" },
  ])("says a URL that $saving saves is saved", ({ selector }) => {
    config.set("commerce.instance", globalInstance);
    config.set("commerce.aliases", {
      "org@AdobeOrg": { aliased: "https://aliased.example.com" },
    });

    bindLocally({
      orgId: "org@AdobeOrg",
      baseUrl: "https://shop.example.com",
      type: "paas",
    });

    expect(
      runHook("commerce:instance:resolve", { root, selector })
    ).toMatchObject({ results: [{ source: "selector", saved: true }] });
  });

  it("returns the instance bound in the root's .aio over the global one, with the global one next to it", () => {
    config.set("commerce.instance", globalInstance);

    bindLocally({
      orgId: "other@AdobeOrg",
      baseUrl: "https://shop.example.com",
      type: "paas",
    });

    expect(runHook("commerce:instance:resolve", { root })).toStrictEqual({
      results: [
        {
          orgId: "other@AdobeOrg",
          baseUrl: "https://shop.example.com",
          type: "paas",
          aliases: [],
          source: "local",
          saved: true,
          global: globalInstance,
        },
      ],
      errors: [],
    });
  });

  it("fails with org-mismatch on a saved instance of another organization when asked to check it", () => {
    bindLocally({
      orgId: "other@AdobeOrg",
      baseUrl: "https://shop.example.com",
      type: "paas",
    });

    expect(
      runHook("commerce:instance:resolve", { root, checkOrg: true })
    ).toStrictEqual({
      results: [],
      errors: [{ code: "org-mismatch", exit: "failed" }],
    });
  });

  it("returns the global selection whatever the AIO_* variables say", () => {
    config.set("commerce.instance", globalInstance);

    expect(
      runHook("commerce:instance:resolve", { root }, instanceVariables)
    ).toStrictEqual({
      results: [
        { ...globalInstance, aliases: [], source: "global", saved: true },
      ],
      errors: [],
    });
  });

  it("returns a SaaS instance saved before entries had a name", () => {
    const { name, ...unnamed } = globalInstance;

    config.set("commerce.instance", unnamed);

    expect(runHook("commerce:instance:resolve", { root })).toStrictEqual({
      results: [{ ...unnamed, aliases: [], source: "global", saved: true }],
      errors: [],
    });
  });

  it("returns nothing when no instance is selected", () => {
    expect(runHook("commerce:instance:resolve", { root })).toStrictEqual({
      results: [null],
      errors: [],
    });
  });

  it("fails with invalid-context on a saved entry that is not an instance", () => {
    bindLocally({ orgId: "org@AdobeOrg", baseUrl: "https://shop.example.com" });

    expect(runHook("commerce:instance:resolve", { root })).toStrictEqual({
      results: [],
      errors: [{ code: "invalid-context", exit: "failed" }],
    });
  });
});
