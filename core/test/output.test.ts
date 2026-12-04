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

import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { parseDuration } from "#duration";
import { maskSecrets } from "#mask";
import { createLog } from "#output/log";
import { formatMessage, formatTree, wrapText } from "#output/style";
import { renderPreview } from "#preview";
import { collect } from "#test/fixtures/run-command";

describe("durations", () => {
  it.each([
    ["90s", 90_000],
    ["20m", 1_200_000],
    ["1h", 3_600_000],
  ])("parses %s", (input, expected) => {
    expect(parseDuration(input)).toBe(expected);
  });

  it.each(["", "0s", "1.5m", "90", "5d", "-1m", "597h"])(
    "rejects %j",
    (input) => {
      expect(() => parseDuration(input)).toThrow(Error);
    }
  );
});

describe("formatting", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("draws a tree", () => {
    expect(formatTree(["one", "two", "three"])).toBe(
      ["  ├── one", "  ├── two", "  └── three"].join("\n")
    );
  });

  it.each([
    ["a plain line", "alpha beta gamma", 10, "alpha beta\ngamma"],
    [
      "a branch under its text, keeping the trunk going",
      ["  ├── alpha beta gamma", "  └── delta"].join("\n"),
      16,
      ["  ├── alpha beta", "  │   gamma", "  └── delta"].join("\n"),
    ],
    [
      "the last branch under spaces",
      "  └── alpha beta gamma",
      16,
      ["  └── alpha beta", "      gamma"].join("\n"),
    ],
    ["a word longer than the line", "abcdefghij", 4, "abcd\nefgh\nij"],
  ])("wraps %s", (_case, text, width, expected) => {
    expect(wrapText(text, width)).toBe(expected);
  });

  it("puts clack's guide line above a message, and none above a tight one", () => {
    const output = collect();
    const log = createLog(output.stream);

    log.info("one");

    log.info.tight("two");

    log.message("three");

    expect(output.read()).toBe(
      ["│", "●  one", "●  two", "│", "│  three", ""].join("\n")
    );
  });

  it("styles code spans only with colors", () => {
    vi.stubEnv("FORCE_COLOR", "1");

    expect(formatMessage("Run `aio login`.")).toBe(
      "Run \u001B[36maio login\u001B[39m."
    );

    vi.stubEnv("FORCE_COLOR", "0");

    expect(formatMessage("Run `aio login`.")).toBe("Run `aio login`.");
  });
});

describe("masking", () => {
  it("masks secret keys in any case, bearer tokens and the plugin's own keys", () => {
    expect(
      maskSecrets(
        {
          id: "x-1",
          nested: [{ ACCESS_TOKEN: "a", note: "Bearer b" }],
          encryptionKey: "c",
          count: 2,
        },
        ["encryptionKey"]
      )
    ).toStrictEqual({
      id: "x-1",
      nested: [{ ACCESS_TOKEN: "[redacted]", note: "[redacted]" }],
      encryptionKey: "[redacted]",
      count: 2,
    });
  });
});

describe("dry-run preview", () => {
  it("shows the target, then each change", () => {
    const output = collect();

    renderPreview(createLog(output.stream), {
      dryRun: true,
      target: { org: "org@AdobeOrg", instance: { id: "t-1", name: "Shop" } },
      changes: [{ action: "delete", resource: "instance", id: "t-1" }],
    });

    const text = output.read();

    expect(text.indexOf("org@AdobeOrg")).toBeLessThan(
      text.indexOf("delete instance t-1")
    );
  });
});
