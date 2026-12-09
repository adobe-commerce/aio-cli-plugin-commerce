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

/**
 * A Commerce instance: the base URL that selects it, whether it is SaaS or PaaS, and the IMS
 * organization it belongs to.
 */
export interface Instance {
  baseUrl: string;
  type: "saas" | "paas";
  orgId: string;
}

/**
 * The rows that name the instance a command acts on, for the command's context: its name when it
 * has one, its base URL as a link, and where it came from when the user didn't give it.
 *
 * @param instance - The instance's name, its base URL, and its source as people read it, such as
 * "saved default".
 *
 * @example
 * output.context(instanceContext({ baseUrl, source: "saved default" }));
 */
export const instanceContext = ({
  name,
  baseUrl,
  source,
}: {
  name?: string;
  baseUrl: string;
  source?: string;
}) => {
  const rows: Row[] = [
    ...(name === undefined ? [] : [["Instance", name] as const]),
    ["Base URL", { text: baseUrl, href: baseUrl }],
    ...(source === undefined ? [] : [["Source", source] as const]),
  ];

  return rows;
};

/**
 * What a `--dry-run` acts on. A command that changes local files sets `file` for one file, or
 * `folder` for the folder of a project whose files it changes.
 */
interface PreviewTarget {
  /** The organization, or `null` for a change that acts on none, such as one to local files only. */
  org: string | null;
  /**
   * The instance, or `null` for a change that acts on none. `name` is how people know it, where the
   * plugin has one. A plugin may add fields for scripts, such as the instance's id.
   */
  instance: (Pick<Instance, "baseUrl" | "type"> & { name?: string }) | null;
  /** The one local file the change writes. */
  file?: string;
  /** The folder whose files the change writes, such as an app project's. */
  folder?: string;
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
 * Prints a `--dry-run` for people on stdout: the organization, the instance, the file and the
 * folder the target names, as rows, then each change, then the note. The instance shows by its
 * name when it has one, else by its base URL.
 *
 * @param preview - The preview.
 * @param output - The command's output.
 */
export const renderPreview = (preview: PreviewInput, output: Output) => {
  const { org, instance, file, folder } = preview.target;
  const rows: Row[] = [];

  if (org !== null) {
    rows.push(["Organization", org]);
  }

  if (instance !== null) {
    const link = { text: instance.baseUrl, href: instance.baseUrl };

    rows.push(["Instance", instance.name ?? link]);

    if (instance.name !== undefined) {
      rows.push(["Base URL", link]);
    }

    rows.push(["Type", instance.type]);
  }

  if (file !== undefined) {
    rows.push(["File", file]);
  }

  if (folder !== undefined) {
    rows.push(["Folder", folder]);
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

    if (change.rows !== undefined && change.rows.length > 0) {
      output.print("");
      output.rows(change.rows);
    }
  }

  if (preview.note !== undefined) {
    output.print(`${gap}${preview.note}`);
  }
};
