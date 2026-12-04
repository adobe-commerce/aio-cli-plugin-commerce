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

import type { Log } from "#output/log";
import { formatTree, value } from "#output/style";

/** A change a `--dry-run` would make. Plugins may add fields, such as the request it would send. */
export interface PreviewChange {
  action: string;
  resource: string;
  id?: string;
}

/** What a `--dry-run` acts on: an org and an instance, or a local file. */
export interface PreviewTarget {
  org: string | null;
  instance?: { id: string | null; name: string | null };
  /** The file a command that only changes local files would change. */
  file?: string;
}

/** The `--json` document of a `--dry-run`. */
export interface Preview<
  TChange extends PreviewChange = PreviewChange,
  TTarget extends PreviewTarget = PreviewTarget,
> {
  dryRun: true;
  /** What a plugin's target adds, such as the instance base URL, appears only in the `--json` document. */
  target: TTarget;
  changes: TChange[];
  /** What the preview could not check, such as a request the service did not validate. */
  note?: string;
}

/**
 * Prints a `--dry-run` for people: the target first, then each change, then the note.
 *
 * @param log - The command's log.
 * @param preview - The preview.
 */
export const renderPreview = (log: Log, preview: Preview) => {
  const { target } = preview;
  const { instance } = target;

  log.info(
    target.file === undefined
      ? [
          `Organization: ${value(target.org ?? "(none)")}`,
          `Instance: ${value(instance?.id ?? "(not assigned)")} ${instance?.name ?? ""}`.trimEnd(),
        ].join("\n")
      : `File: ${value(target.file)}`
  );

  log.step(
    preview.changes.length === 0
      ? "Nothing would change."
      : `Would change:\n${formatTree(
          preview.changes.map(({ action, resource, id }) =>
            [action, resource, id === undefined ? "" : value(id)]
              .join(" ")
              .trimEnd()
          )
        )}`
  );

  if (preview.note !== undefined) {
    log.message(preview.note);
  }
};
