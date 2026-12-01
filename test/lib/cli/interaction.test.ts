import { CANCEL_SYMBOL } from "@clack/prompts";
import { describe, expect, it } from "vite-plus/test";

import { canPrompt, promptValue } from "#source/lib/cli/interaction";

describe("interaction policy", () => {
  it.each([
    [false, false, false, false, false],
    [false, true, false, false, false],
    [true, false, false, false, false],
    [true, true, false, false, true],
    [false, false, true, false, false],
    [false, true, true, false, false],
    [true, false, true, false, false],
    [true, true, true, false, false],
    [false, false, false, true, false],
    [false, true, false, true, false],
    [true, false, false, true, false],
    [true, true, false, true, false],
    [false, false, true, true, false],
    [false, true, true, true, false],
    [true, false, true, true, false],
    [true, true, true, true, false],
  ])(
    "gates stdin=%s stdout=%s json=%s CI=%s",
    (stdin, stdout, json, ci, expected) => {
      expect(canPrompt({ stdin, stdout, json, ci })).toBe(expected);
    }
  );

  it("turns clack cancellation into silent exit 130", () => {
    expect(() => promptValue(CANCEL_SYMBOL)).toThrow(
      expect.objectContaining({
        exitCode: 130,
        message: "",
        hint: "",
      })
    );
  });
});
