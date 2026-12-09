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

import { CommandError } from "#errors";
import { runPluginHook } from "#hook";
import { instanceContext } from "#output/preview";

import type { Config } from "@oclif/core";
import type * as v from "valibot";
import type { Diagnostics } from "#diagnostics";
import type { NextCommand } from "#errors";

/**
 * How context rows name where an instance came from when the command wasn't given it, the same in
 * every plugin.
 */
export const INSTANCE_SOURCES = {
  local: "selected by this project",
  global: "saved default",
} as const;

/** The package whose instance plugin answers the `commerce:instance:resolve` hook. */
const INSTANCE_PROVIDER = "@adobe/aio-cli-plugin-commerce";

/**
 * What core reads from the `commerce:instance:resolve` hook's answer. A plugin's schema of the
 * answer may read more.
 */
export interface ResolvedInstance {
  baseUrl: string;
  name?: string;
  source: "selector" | keyof typeof INSTANCE_SOURCES;
}

/**
 * The `missing-input` error of a command that has no instance to act on.
 *
 * @param command - The words of the command as the user ran it.
 * @param positional - Whether the command takes the instance as `<instance>` rather than
 * `--instance`.
 * @param next - The plugin's own steps, after core's.
 */
const missingInstance = (
  command: readonly string[],
  positional: boolean,
  next: readonly NextCommand[]
) =>
  new CommandError({
    code: "missing-input",
    exit: "usage",
    message: `Missing ${positional ? "<instance>" : "--instance"}.`,
    hint: "No instance is selected for this project or saved as the default. To save one, run `aio commerce instance use <instance>`.",
    next: [
      {
        label: "Run it with the instance",
        command: [
          ...command,
          ...(positional ? ["<instance>"] : ["--instance", "<instance>"]),
        ],
      },
      {
        label: "To see the instances, run",
        command: ["aio", "commerce", "instance", "list"],
      },
      ...next,
    ],
    details: { missing: ["instance"], invalid: [] },
  });

/** What a command's `requireInstance` asks of the `commerce:instance:resolve` hook. */
export interface InstanceRequest<S> {
  /** The plugin's schema of the hook's answer. */
  answer: S;
  /** The folder whose `.aio` the hook reads, the current folder by default. */
  root?: string;
  /** Whether a saved instance must belong to the organization aio is logged in to, on by default. */
  checkOrg?: boolean;
  /** Off for a command that prints the instance itself. */
  context?: boolean;
  /** The plugin's own steps for the `missing-input` error, after core's two. */
  next?: readonly NextCommand[];
}

/**
 * Runs the `commerce:instance:resolve` hook for a command's `requireInstance`.
 *
 * @param selector - What the user gave as the instance, if anything.
 * @param request - The answer's schema and the hook's options.
 * @param command - The command's config and diagnostics, its words, and whether it takes the
 * instance as `<instance>`.
 *
 * @returns The instance, and the context rows that name it with where it came from: none when the
 * selector named it or `context` is off.
 *
 * @throws {CommandError} `missing-input`, exit 2, when the hook answers with no instance.
 */
export const resolveRequiredInstance = async <
  S extends v.GenericSchema<unknown, ResolvedInstance | null>,
>(
  selector: string | undefined,
  {
    answer,
    root = process.cwd(),
    checkOrg = true,
    context = true,
    next = [],
  }: InstanceRequest<S>,
  command: {
    config: Config;
    diagnostics: Diagnostics;
    command: readonly string[];
    positional: boolean;
  }
) => {
  const instance = await runPluginHook(
    {
      event: "commerce:instance:resolve",
      options: { selector, root, checkOrg },
      answer,
      provider: INSTANCE_PROVIDER,
    },
    command
  );

  if (instance === null) {
    throw missingInstance(command.command, command.positional, next);
  }

  const rows =
    !context || instance.source === "selector"
      ? []
      : instanceContext({
          baseUrl: instance.baseUrl,
          name: instance.name,
          source: INSTANCE_SOURCES[instance.source],
        });

  return { instance, context: rows };
};
