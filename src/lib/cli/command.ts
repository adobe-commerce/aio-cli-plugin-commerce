import { Command, Flags } from "@oclif/core";

import { InstanceError } from "./error.ts";

export const instanceFlag = {
  instance: Flags.string({
    description: "Instance base URL (not an ID or name)",
  }),
};

export const previewFlag = {
  "dry-run": Flags.boolean({
    default: false,
    description: "Preview without executing mutations or saving context",
  }),
};

export abstract class InstanceCommand extends Command {
  static override flags = {
    json: Flags.boolean({
      description: "Return machine-readable JSON",
      default: false,
    }),
  };

  protected output<T>(data: T, json: boolean) {
    this.log(json ? JSON.stringify(data) : JSON.stringify(data, null, 2));

    return data;
  }

  protected override catch(error: Error) {
    if ("oclif" in error && error.message === "EEXIT: 0") {
      throw error;
    }

    const failure =
      error instanceof InstanceError
        ? error
        : new InstanceError(
            "COMMAND_FAILED",
            "The command could not be completed.",
            "Check the arguments with --help and verify your aio login.",
            "oclif" in error ? 2 : 1
          );

    const details: unknown = failure.details;

    if (this.argv.includes("--json")) {
      this.log(
        JSON.stringify({
          error: {
            code: failure.code,
            message: failure.message,
            hint: failure.hint,
            details,
          },
        })
      );

      return this.exit(failure.exitCode);
    }

    if (details !== undefined) {
      this.log(JSON.stringify(details, null, 2));
    }

    return this.error(`${failure.message}\n${failure.hint}`, {
      code: failure.code,
      exit: failure.exitCode,
    });
  }
}
