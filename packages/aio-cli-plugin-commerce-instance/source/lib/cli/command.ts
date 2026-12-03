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

import { log } from "@clack/prompts";
import { Command, Flags } from "@oclif/core";

import { createDiagnostics } from "#lib/cli/diagnostics";
import { CommandError } from "#lib/cli/error";

const failureFor = (error: Error) =>
  error instanceof CommandError
    ? error
    : new CommandError(
        "oclif" in error ? "invalid-input" : "command-failed",
        "oclif" in error
          ? "The command arguments are invalid."
          : "The command could not be completed.",
        "Check the arguments with --help and verify your aio login.",
        "oclif" in error ? 2 : 1
      );

/** Native oclif JSON results with clack human output and sanitized failures. */
export abstract class CommerceCommand extends Command {
  static override flags = {
    verbose: Flags.boolean({
      description: "Write masked diagnostics to stderr",
      default: false,
    }),
  };

  protected readonly diagnostics = createDiagnostics(
    this.argv.includes("--verbose")
  );

  /**
   * Workaround for aio-cli 11.2.0, whose `bin/run` does `run().then(flush)`: it passes
   * the command's result to oclif's `flush(ms)` as its timeout, so Node warns about a
   * NaN timeout and flush gives up after 1 ms. oclif has already printed the result by
   * the time `super._run()` returns, so nothing is lost by returning nothing.
   * Remove once https://github.com/adobe/aio-cli/pull/859 is released.
   */
  // oxlint-disable-next-line landmines/no-explicit-return-types -- oclif declares _run generic, and an override must keep its signature.
  protected override async _run<T>(): Promise<T> {
    await super._run<T>();

    // SAFETY: aio's launcher and oclif's execute only pass this value on (to flush) or drop it.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- No T exists to return; see above.
    return undefined as T;
  }

  protected output<T>(data: T) {
    if (!this.jsonEnabled()) {
      log.info(JSON.stringify(data, null, 2), { output: process.stdout });
    }

    return data;
  }

  protected override toErrorJson = (error: Error) => {
    const failure = failureFor(error);
    const details: unknown = failure.details;

    this.diagnostics.debug("Command failed", { code: failure.code, details });

    return {
      error: {
        code: failure.code,
        message: failure.message,
        hint: failure.hint,
        details,
      },
    };
  };

  protected override async catch(error: Error) {
    if ("oclif" in error && error.message === "EEXIT: 0") {
      throw error;
    }

    const failure = failureFor(error);

    const details: unknown = failure.details;

    process.exitCode = failure.exitCode;

    if (failure.exitCode === 130) {
      if (details !== undefined) {
        this.diagnostics.fatal(failure.message, details);
      }

      await this.diagnostics.flush();

      return;
    }

    const serialized = this.toErrorJson(failure);

    await this.diagnostics.flush();

    if (this.jsonEnabled()) {
      this.logJson(serialized);

      return;
    }

    log.error(failure.message, { output: process.stderr });

    log.message(failure.hint, { output: process.stderr });

    if (details !== undefined) {
      log.message(JSON.stringify(details, null, 2), { output: process.stderr });
    }
  }
}
