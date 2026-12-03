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

import { createDiagnostics } from "#source/lib/cli/diagnostics";
import { CommandError } from "#source/lib/cli/error";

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
