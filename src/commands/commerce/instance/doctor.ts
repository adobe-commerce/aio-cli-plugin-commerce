import { Flags } from "@oclif/core";

import { CommandError } from "#source/lib/cli/error";
import { parseChecks, runDoctor } from "#source/lib/instance/api/doctor";
import { InstanceCommand, instanceFlag } from "#source/lib/instance/command";
import { resolveInstance } from "#source/lib/instance/context/resolve";

/** Report bounded, read-only capability checks without repairs or side effects. */
export default class Doctor extends InstanceCommand {
  static override enableJsonFlag = true;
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

    const target = await resolveInstance(flags.instance, this.jsonEnabled());

    const result = await runDoctor(target, checks);

    if (result.checks.some((check) => check.status === "failed")) {
      throw new CommandError(
        "DOCTOR_FAILED",
        "One or more doctor checks failed.",
        "Review the check diagnostics and remediation.",
        1,
        result
      );
    }

    return this.output(result);
  }
}
