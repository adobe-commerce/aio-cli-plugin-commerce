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

import { isMap, isSeq } from "yaml";
import type { Document, YAMLMap, YAMLSeq } from "yaml";

import { CommandError } from "#lib/errors";

/**
 * The map or sequence at `path` of a YAML document, created with the keys that lead to it when it
 * is missing. A key with an empty value, such as `hooks:` alone, counts as missing.
 *
 * @param doc - The document, edited in place.
 * @param path - The keys that lead to the node.
 * @param empty - The node to insert when it is missing, `new YAMLMap()` or `new YAMLSeq()`. Its
 * kind is the kind the node must have.
 * @param decoration - The comment line and the blank line above the key of a node it creates. A
 * node that exists stays as the user wrote it.
 *
 * @throws {CommandError} `invalid-project-file` if the node at `path` is of another kind.
 */
export const ensureYamlNode = <T extends YAMLMap | YAMLSeq>(
  doc: Document,
  path: string[],
  empty: T,
  decoration: { comment?: string; blankLineBefore?: boolean } = {}
) => {
  // oxlint-disable-next-line anti-slop/no-unknown-parameters -- yaml types every node as unknown.
  const hasKind = (node: unknown): node is T =>
    isMap(empty) ? isMap(node) : isSeq(node);

  // An empty value reads as null.
  const node = doc.getIn(path);

  if (hasKind(node)) {
    return node;
  }

  if (node !== undefined && node !== null) {
    throw new CommandError({
      code: "invalid-project-file",
      message: `Expected a ${isMap(empty) ? "map" : "sequence"} at ${path.join(".")}.`,
    });
  }

  if (node === null) {
    doc.deleteIn(path);
  }

  const pair = doc.createPair(path.at(-1), empty);

  pair.key.spaceBefore = decoration.blankLineBefore;

  pair.key.commentBefore =
    decoration.comment === undefined ? undefined : ` ${decoration.comment}`;

  if (path.length === 1) {
    doc.add(pair);
  } else {
    doc.addIn(path.slice(0, -1), pair);
  }

  return empty;
};
