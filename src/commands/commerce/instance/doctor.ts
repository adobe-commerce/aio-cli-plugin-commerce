import { Flags } from "@oclif/core";

import { parseChecks, runDoctor } from "../../../lib/api/doctor.ts";
import { InstanceCommand, instanceFlag } from "../../../lib/cli/command.ts";
import { InstanceError } from "../../../lib/cli/error.ts";
import { resolveInstance } from "../../../lib/context/resolve.ts";

export default class Doctor extends InstanceCommand {
  static override description =
    "Run read-only checks against supported instance capabilities.";
  static override flags = {
    ...InstanceCommand.flags,
    ...instanceFlag,
    checks: Flags.string({
      description: "Comma-separated graphql,rest,admin,assets checks",
    }),
  };

  override async run() {
    const { flags } = await this.parse(Doctor);

    const checks = parseChecks(flags.checks);

    const target = await resolveInstance(flags.instance);

    const result = await runDoctor(target, checks);

    if (result.checks.some((check) => check.status === "failed")) {
      throw new InstanceError(
        "DOCTOR_FAILED",
        "One or more doctor checks failed.",
        "Review the check diagnostics and remediation.",
        1,
        result
      );
    }

    this.output(result, flags.json);
  }
}
