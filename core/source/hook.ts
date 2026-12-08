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

import * as v from "valibot";

import { CommandError } from "#errors";

import type { Config } from "@oclif/core";
import type { Jsonifiable } from "type-fest";
import type { Diagnostics } from "#diagnostics";

/** An oclif hook that another plugin answers, and the answer the caller can read. */
export interface PluginHook<S extends v.GenericSchema> {
  /** The hook's name, such as `commerce:instance:resolve`. */
  event: string;
  /** What the hook takes. */
  options: { [key: string]: Jsonifiable | undefined };
  /** The answer the caller can read, parsed as input it doesn't own. */
  answer: S;
  /** The package to install when no plugin answers the hook. */
  provider: string;
}

/**
 * Runs an oclif hook that another plugin answers and returns its answer, parsed. oclif hands back
 * an error the hook throws instead of throwing it; this throws it.
 *
 * @param hook - The hook, what it takes, its answer and the package that provides it.
 * @param command - The oclif config that runs the hook, and the diagnostics that log each step.
 *
 * @throws {CommandError} `plugin-missing` when no installed plugin answers the hook, and
 * `invalid-hook-answer` when the answer doesn't parse.
 * @throws {Error} The error the hook threw.
 */
export const runPluginHook = async <S extends v.GenericSchema>(
  { event, options, answer, provider }: PluginHook<S>,
  { config, diagnostics }: { config: Config; diagnostics: Diagnostics }
) => {
  diagnostics.debug(`Running the ${event} hook`, options);

  const { failures, successes } = await config.runHook(event, options);
  const [failure] = failures;

  if (failure) {
    diagnostics.debug(`The ${event} hook of ${failure.plugin.name} failed`);
    throw failure.error;
  }

  const [success] = successes;

  if (!success) {
    throw new CommandError({
      code: "plugin-missing",
      message: `No installed plugin answers the ${event} hook, which ${provider} provides.`,
      next: [
        {
          label: `Install ${provider}`,
          command: ["aio", "plugins", "install", provider],
        },
      ],
      details: { hook: event, provider },
    });
  }

  const plugin = success.plugin.name;
  // oclif types a hook's answer as any.
  const result: unknown = success.result;

  diagnostics.debug(`The ${event} hook of ${plugin} answered`, {
    result,
  });

  const parsed = v.safeParse(answer, result);

  if (!parsed.success) {
    throw new CommandError({
      code: "invalid-hook-answer",
      message: `The ${event} hook of ${plugin} answered with something this command can't read.`,
      next: [
        { label: "Update the plugins", command: ["aio", "plugins", "update"] },
      ],
      details: { hook: event, plugin },
    });
  }

  return parsed.output;
};
