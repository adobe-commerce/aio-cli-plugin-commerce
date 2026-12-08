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

import type { Row } from "#errors";
import type { Output } from "#output/print";

/** What a `--dry-run` acts on. A command that only changes local files sets `file` too. */
interface PreviewTarget {
  org: string | null;
  instance: {
    id: string | null;
    name: string | null;
    baseUrl: string | null;
    type: "saas" | "paas" | null;
  } | null;
  file?: string;
}

/** A change a `--dry-run` would make. A command may add fields for scripts, such as the request. */
interface PreviewChange {
  action: string;
  resource: string;
  id?: string;
  /** The sentence people read, with the command's own verb, such as "Would delete test-instance." */
  summary: string;
  /** Facts about the change, printed under the sentence. */
  rows?: readonly Row[];
  /** Adds "This cannot be undone." to the sentence. */
  irreversible?: boolean;
}

/** The `--json` document of a `--dry-run`, without `dryRun: true`, which core adds. */
export interface PreviewInput {
  target: PreviewTarget;
  changes: readonly PreviewChange[];
  /** What the preview could not check, such as a request the service did not validate. */
  note?: string;
}

/**
 * Prints a `--dry-run` for people on stdout: the target as rows, without the organization and the
 * instance when it names neither, then each change, then the note.
 *
 * @param preview - The preview.
 * @param output - The command's output.
 */
export const renderPreview = (preview: PreviewInput, output: Output) => {
  const { target } = preview;
  const { instance } = target;

  // A command that changes only local files acts on no organization or instance.
  const rows: Row[] =
    target.org === null && instance === null
      ? []
      : [
          ["Organization", target.org ?? "none"],
          ["Instance", instance?.name ?? instance?.id ?? "none"],
        ];

  if (instance !== null && instance.baseUrl !== null) {
    rows.push(["Base URL", { text: instance.baseUrl, href: instance.baseUrl }]);
  }

  if (instance !== null && instance.type !== null) {
    rows.push(["Type", instance.type]);
  }

  if (target.file !== undefined) {
    rows.push(["File", target.file]);
  }

  // A blank line separates each block from the one before it.
  let gap = "";

  if (rows.length > 0) {
    output.rows(rows);
    gap = "\n";
  }

  if (preview.changes.length === 0) {
    output.print(`${gap}Nothing would change.`);
    gap = "\n";
  }

  for (const change of preview.changes) {
    output.print(
      `${gap}${change.summary}${change.irreversible === true ? " This cannot be undone." : ""}`
    );
    gap = "\n";

    if (change.rows !== undefined) {
      output.rows(change.rows);
    }
  }

  if (preview.note !== undefined) {
    output.print(`${gap}${preview.note}`);
  }
};
