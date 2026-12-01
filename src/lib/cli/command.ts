import { log } from "@clack/prompts";
import { Command, Flags } from "@oclif/core";

import { createDiagnostics } from "#source/lib/cli/diagnostics";
import { InstanceError } from "#source/lib/cli/error";
import { renderPreview } from "#source/lib/cli/preview";
import type { preview } from "#source/lib/cli/preview";

/** URL-only instance selection shared by commands with an existing target. */
export const instanceFlag = {
  instance: Flags.string({
    description: "Instance base URL (not an ID or name)",
  }),
};

/** Preview flags for commands that can change remote state or local context. */
export const previewFlag = {
  "dry-run": Flags.boolean({
    default: false,
    description: "Preview without executing mutations or saving context",
  }),
};

const failureFor = (error: Error) =>
  error instanceof InstanceError
    ? error
    : new InstanceError(
        "oclif" in error ? "invalid-input" : "command-failed",
        "oclif" in error
          ? "The command arguments are invalid."
          : "The command could not be completed.",
        "Check the arguments with --help and verify your aio login.",
        "oclif" in error ? 2 : 1
      );

/** Native oclif JSON results with clack human output and sanitized failures. */
export abstract class InstanceCommand extends Command {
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

  protected preview(data: ReturnType<typeof preview>) {
    if (!this.jsonEnabled()) {
      renderPreview(data);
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
