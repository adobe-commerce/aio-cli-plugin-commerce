import config from "@adobe/aio-lib-core-config";
import { describe, expect, it, vi } from "vite-plus/test";

import { getOrgId } from "#source/lib/auth/session";
import {
  clearInstance,
  getInstance,
  readInstance,
  setInstance,
} from "#source/lib/instance/context/store";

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

  it("rejects malformed saved context rather than silently selecting something else", () => {
    config.set("commerce.instance", { baseUrl: "https://example.com" });

    expect(readInstance).toThrow("context is invalid");
  });
});
