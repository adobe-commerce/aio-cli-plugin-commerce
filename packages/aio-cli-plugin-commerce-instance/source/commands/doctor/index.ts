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

import { CommandError } from "@aio-cli-plugin-commerce/common/errors";
import { Flags } from "@oclif/core";

import { parseChecks, runDoctor } from "#commands/doctor/checks";
import { InstanceCommand, instanceFlag } from "#lib/instance/command";
import { resolveInstance } from "#lib/instance/context/resolve";

/** Report bounded, read-only capability checks without repairs or side effects. */
export default class Doctor extends InstanceCommand<typeof Doctor> {
  static override enableJsonFlag = true;
  static override description =
    "Run read-only checks against supported instance capabilities.";
  static override flags = {
    ...instanceFlag,
    checks: Flags.string({
      description: "Comma-separated graphql,rest,admin,assets checks",
    }),
  };

  override async run() {
    const { flags } = this;
    const checks = parseChecks(flags.checks);

    const target = await resolveInstance(flags.instance, this.session);

    const result = await runDoctor(
      { ...target, session: this.session },
      checks
    );

    if (result.checks.some((check) => check.status === "failed")) {
      throw new CommandError({
        code: "doctor-failed",
        message: "One or more doctor checks failed.",
        hint: "Review the check diagnostics and remediation.",
        details: result,
      });
    }

    return this.result(result);
  }
}
