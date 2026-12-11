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

import { Writable } from "node:stream";

import { describe, expect, it } from "vite-plus/test";

import { layoutAfter, promptStream, separatorAbove } from "#output/layout";

import type { Block, Layout } from "#output/layout";

const answered: Layout = { tail: "rail", flow: true };

describe(separatorAbove, () => {
  it.each<[string, Block, Layout, string]>([
    ["a message under an answered prompt", "message", answered, "guide"],
    ["context rows under an answered prompt", "context", answered, "guide"],
    ["a prompt under an answered prompt", "prompt", answered, "guide"],
    ["a result under an answered prompt", "stdout", answered, "blank"],
    [
      "a prompt under context rows",
      "prompt",
      { tail: "context", flow: false },
      "blank",
    ],
    [
      "a message under context rows",
      "message",
      { tail: "context", flow: false },
      "blank",
    ],
    [
      "context rows under context rows",
      "context",
      { tail: "context", flow: false },
      "none",
    ],
    [
      "context rows under a message",
      "context",
      { tail: "message", flow: false },
      "blank",
    ],
    [
      "a message under a follow's tree",
      "message",
      { tail: "tree", flow: true },
      "blank",
    ],
    [
      "a message under a result in a flow",
      "message",
      { tail: "stdout", flow: true },
      "blank",
    ],
    ["the first prompt", "prompt", { tail: "start", flow: false }, "blank"],
    ["the first result", "stdout", { tail: "start", flow: false }, "none"],
    [
      "a result under a result",
      "stdout",
      { tail: "stdout", flow: false },
      "none",
    ],
  ])("puts %s", (_case, block, layout, separator) => {
    expect(separatorAbove(block, layout)).toBe(separator);
  });
});

describe(layoutAfter, () => {
  it.each<[Block, Layout, Layout]>([
    ["prompt", { tail: "start", flow: false }, answered],
    ["tree", { tail: "rail", flow: true }, { tail: "tree", flow: true }],
    ["message", { tail: "tree", flow: true }, answered],
    [
      "message",
      { tail: "context", flow: false },
      { tail: "message", flow: false },
    ],
    ["stdout", answered, { tail: "stdout", flow: true }],
  ])("records a %s after %j as %j", (block, layout, after) => {
    expect(layoutAfter(block, layout)).toStrictEqual(after);
  });
});

const terminal = () => {
  const chunks: string[] = [];

  const stream = Object.assign(
    new Writable({
      decodeStrings: false,
      write(chunk: string, _encoding, done) {
        chunks.push(chunk);

        done();
      },
    }),
    { isTTY: true, columns: 80 }
  );

  return { stream, written: () => chunks.join("") };
};

describe(promptStream, () => {
  const frame = ["\u001B[90m│\u001B[39m", "◆  Name?", "│  _", "└", ""].join(
    "\n"
  );

  it("writes clack's guide line above a prompt blank off the rail, and only the first one", () => {
    const { stream, written } = terminal();
    const output = promptStream(stream, { tail: "context", flow: false });

    output.write("\u001B[?25l");
    output.write(frame);
    output.write("│\n");

    expect(written()).toBe(
      ["\u001B[?25l", "◆  Name?", "│  _", "└", "│", ""].join("\n")
    );
  });

  it("keeps clack's guide line above a prompt under a block on the rail", () => {
    const { stream, written } = terminal();

    promptStream(stream, answered).write(frame);

    expect(written()).toBe(frame);
  });
});
