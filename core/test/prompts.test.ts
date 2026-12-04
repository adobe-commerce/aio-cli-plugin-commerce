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

import { PassThrough } from "node:stream";

import { CANCEL_SYMBOL } from "@clack/prompts";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { createLog } from "#output/log";
import {
  answerOrExit,
  canPrompt,
  requireConfirmation,
  requireInput,
} from "#prompts";
import { collect } from "#test/fixtures/run-command";

const contextFor = (options: {
  stdin: boolean;
  stdout: boolean;
  json: boolean;
  ci: boolean;
}) => {
  vi.stubEnv("CI", options.ci ? "true" : "");

  const stdout = collect(options.stdout).stream;
  const stderr = collect().stream;

  return {
    json: options.json,
    output: {
      stdin: Object.assign(new PassThrough(), { isTTY: options.stdin }),
      stdout,
      stderr,
      log: createLog(stdout),
      stderrLog: createLog(stderr),
    },
  };
};

describe("prompts", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    [{ stdin: true, stdout: true, json: false, ci: false }, true],
    [{ stdin: false, stdout: true, json: false, ci: false }, false],
    [{ stdin: true, stdout: false, json: false, ci: false }, false],
    [{ stdin: true, stdout: true, json: true, ci: false }, false],
    [{ stdin: true, stdout: true, json: false, ci: true }, false],
  ])("allows a prompt for %j: %s", (options, expected) => {
    expect(canPrompt(contextFor(options))).toBe(expected);
  });

  it("asks for the flag or -y with exit 2 when it can't prompt", () => {
    const context = contextFor({
      stdin: false,
      stdout: false,
      json: false,
      ci: false,
    });

    expect(() => {
      requireInput(context, "name");
    }).toThrow(expect.objectContaining({ code: "missing-input", exitCode: 2 }));

    expect(() => {
      requireConfirmation(context);
    }).toThrow(
      expect.objectContaining({ code: "confirmation-required", exitCode: 2 })
    );
  });

  it("turns a cancelled prompt into a silent exit 130", () => {
    expect(() => answerOrExit(CANCEL_SYMBOL)).toThrow(
      expect.objectContaining({ code: "cancelled", exitCode: 130, message: "" })
    );
  });
});
