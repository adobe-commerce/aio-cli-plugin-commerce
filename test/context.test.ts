import { readFileSync } from "node:fs";

import config from "@adobe/aio-lib-core-config";
import { describe, expect, it, vi } from "vite-plus/test";

import { getSession } from "../src/lib/auth/session.ts";
import {
  clearInstance,
  getInstance,
  getOrgId,
  readInstance,
  setInstance,
} from "../src/lib/context/instance.ts";
import { resolveInstance, selectInstance } from "../src/lib/context/resolve.ts";
import { normalizeBaseUrl } from "../src/lib/context/url.ts";

describe("global instance context", () => {
  it("persists a normalized base URL across config reloads without changing Console", () => {
    setInstance("https://store.example.com/path/");

    config.reload();

    expect(getInstance()).toStrictEqual({
      orgId: "org@AdobeOrg",
      baseUrl: "https://store.example.com/path",
    });

    expect(getOrgId()).toBe("org@AdobeOrg");

    clearInstance();

    expect(getInstance()).toBeUndefined();
  });

  it("ignores matching environment overrides when reading the stored global default", () => {
    setInstance("https://original.example.com");

    vi.stubEnv("AIO_COMMERCE_INSTANCE_BASEURL", "https://override.example.com");

    config.reload();

    expect(getInstance()?.baseUrl).toBe("https://original.example.com");

    vi.stubEnv("AIO_COMMERCE_INSTANCE_BASEURL", undefined);

    config.reload();
  });

  it("does not fall back when a stored default belongs to another org", async () => {
    setInstance("https://store.example.com");

    config.set("console.org.code", "another@AdobeOrg");

    expect(readInstance()?.orgId).toBe("org@AdobeOrg");

    await expect(resolveInstance()).rejects.toMatchObject({
      code: "ORG_MISMATCH",
    });

    await expect(
      resolveInstance("https://explicit.example.com")
    ).resolves.toMatchObject({
      baseUrl: "https://explicit.example.com",
      orgId: "another@AdobeOrg",
    });
  });

  it("rejects malformed saved context rather than silently selecting something else", () => {
    config.set("commerce.instance", { baseUrl: "https://example.com" });

    expect(readInstance).toThrow("context is invalid");
  });

  it("fails without a selected organization", () => {
    config.delete("console.org");

    expect(getOrgId).toThrow("No global Console organization");
  });

  it.each([
    "tenant-id",
    "ftp://example.com",
    "http://example.com",
    "https://user:password@example.com",
    "https://example.com/?token=secret",
    "https://example.com/#fragment",
  ])("rejects unsafe or non-base URLs: %s", (value) => {
    expect(() => normalizeBaseUrl(value)).toThrow(/base URL/u);
  });

  it.each([
    "https://shop.example.com/graphql",
    "https://shop.example.com/admin/graphql",
    "https://shop.example.com/rest",
    "https://shop.example.com/rest/default/V1/products",
    "https://api.commerce.adobe.com/tenant/V1/products",
    "https://api.commerce.adobe.com/tenant/v1/catalog",
    "https://shop.example.com/tenant/%67raphql",
    "https://shop.example.com/tenant%252fV1/products",
  ])(
    "rejects API endpoint URLs from explicit and saved context: %s",
    async (baseUrl) => {
      await expect(resolveInstance(baseUrl)).rejects.toMatchObject({
        code: "INVALID_INSTANCE_URL",
        exitCode: 2,
      });

      config.set("commerce.instance", { orgId: "org@AdobeOrg", baseUrl });

      expect(getInstance).toThrow(/base URL/u);
    }
  );

  it("allows explicit loopback development without dropping path prefixes", () => {
    expect(normalizeBaseUrl("http://127.0.0.1:8080/commerce/")).toBe(
      "http://127.0.0.1:8080/commerce"
    );
  });

  it("never prompts for an absent target outside a TTY, even with a previous default", async () => {
    setInstance("https://store.example.com");

    await expect(selectInstance()).rejects.toMatchObject({
      code: "INSTANCE_REQUIRED",
    });
  });

  it("uses the current cached IMS login without changing global config", async () => {
    const file = String(process.env.AIO_CONFIG_FILE);
    const before = readFileSync(file, "utf-8");

    await expect(getSession()).resolves.toMatchObject({
      orgId: "org@AdobeOrg",
      headers: { Authorization: "Bearer test-user-token" },
    });

    expect(readFileSync(file, "utf-8")).toBe(before);
  });

  it("fails fast instead of invoking browser login when the cached token expires", async () => {
    config.set("ims.contexts.cli.access_token.expiry", Date.now() - 1);

    await expect(getSession()).rejects.toMatchObject({
      code: "LOGIN_REQUIRED",
    });
  });
});
