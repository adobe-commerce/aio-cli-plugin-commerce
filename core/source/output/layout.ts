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
import { stripVTControlCharacters } from "node:util";

import { log as clackLog } from "@clack/prompts";

import type { OutputStream } from "#output/print";

/**
 * The last block on the terminal: nothing yet, a result on stdout, a message or context rows off
 * clack's rail, a follow's tree, or a block on the rail, such as an answered prompt.
 */
export type Tail = "start" | "stdout" | "message" | "context" | "tree" | "rail";

/**
 * A block about to print: a message, which `next` and an error are too, context rows, a result on
 * stdout, a prompt, or a follow's tree.
 */
export type Block = "message" | "context" | "stdout" | "prompt" | "tree";

/** What a command has printed so far, which decides the line above its next block. */
export interface Layout {
  tail: Tail;
  /** Whether a prompt or a follow ran, which puts messages and context rows on clack's rail. */
  flow: boolean;
}

/** The line above a block: clack's guide line, a blank line, or none. */
export type Separator = "guide" | "blank" | "none";

/**
 * The line above `block`. A block on the rail under another one gets clack's guide line; any other
 * pair of blocks gets one blank line. A result on stdout continues the one before it with no line,
 * and context rows off the rail follow only a message or a result with a blank line.
 *
 * @param block - The block about to print.
 * @param layout - What printed so far.
 */
export const separatorAbove = (block: Block, { tail, flow }: Layout) => {
  const railed =
    block === "prompt" ||
    (flow && (block === "message" || block === "context"));

  let separator: Separator = "blank";

  if (railed && tail === "rail") {
    separator = "guide";
  } else if (block === "stdout" && (tail === "start" || tail === "stdout")) {
    separator = "none";
  } else if (
    block === "context" &&
    !flow &&
    tail !== "message" &&
    tail !== "stdout"
  ) {
    separator = "none";
  }

  return separator;
};

/**
 * What a command has printed once `block` printed.
 *
 * @param block - The block that printed.
 * @param layout - What printed before it.
 */
export const layoutAfter = (block: Block, { flow }: Layout) => {
  const opens = block === "prompt" || block === "tree";
  const nowFlow = flow || opens;

  const tails = {
    message: nowFlow ? "rail" : "message",
    context: nowFlow ? "rail" : "context",
    stdout: "stdout",
    prompt: "rail",
    tree: "tree",
  } as const;

  const layout: Layout = { tail: tails[block], flow: nowFlow };

  return layout;
};

/**
 * The stream a prompt draws on: stderr itself under a block on clack's rail, where clack's guide
 * line above the prompt separates the two, and elsewhere a stream into stderr that writes that
 * line blank. The line stays, so clack's redraws, which count lines from the top of the prompt,
 * still land where they should.
 *
 * @param stream - stderr.
 * @param layout - What printed before the prompt.
 */
export const promptStream = (stream: OutputStream, layout: Layout) => {
  if (separatorAbove("prompt", layout) === "guide") {
    return stream;
  }

  let leading = true;

  const forward = new Writable({
    decodeStrings: false,
    write(chunk: string | Uint8Array, _encoding, done) {
      let text = chunk.toString();
      const end = text.indexOf("\n");

      if (leading && end !== -1) {
        leading = false;

        const guide = stripVTControlCharacters(text.slice(0, end));

        if (guide === "│" || guide === "|") {
          text = text.slice(end);
        }
      }

      stream.write(text);

      done();
    },
  });

  return Object.assign(forward, {
    isTTY: stream.isTTY,
    columns: stream.columns,
  });
};

/**
 * Writes a separator on a stream.
 *
 * @param stream - The stream, stderr.
 * @param separator - The line to write.
 *
 * @returns How many lines it wrote.
 */
export const writeSeparator = (stream: OutputStream, separator: Separator) => {
  if (separator === "guide") {
    clackLog.message([], { output: stream });
  } else if (separator === "blank") {
    stream.write("\n");
  }

  return separator === "none" ? 0 : 1;
};
