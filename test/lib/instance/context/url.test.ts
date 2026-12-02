import { describe, expect, it } from "vite-plus/test";

import { normalizeBaseUrl } from "#source/lib/instance/context/url";

describe("instance base URLs", () => {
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

  it("allows explicit loopback development without dropping path prefixes", () => {
    expect(normalizeBaseUrl("http://127.0.0.1:8080/commerce/")).toBe(
      "http://127.0.0.1:8080/commerce"
    );
  });
});
