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

import { commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { instanceContext } from "@adobe/aio-cli-lib-commerce/output";
import { Flags } from "@oclif/core";

import { CHECKS, runDoctor } from "#commands/doctor/checks";
import { instanceArgs, InstanceCommand } from "#lib/instance/command";
import { instanceWord } from "#lib/instance/context/aliases";
import { resolveInstance, SOURCES } from "#lib/instance/context/resolve";
import { requireSaved } from "#lib/instance/context/saved";
import { requireReady } from "#lib/instance/lifecycle/wait";

/** Report bounded, read-only capability checks without repairs or side effects. */
export default class Doctor extends InstanceCommand<typeof Doctor> {
  static override enableJsonFlag = true;
  static override summary = "Run read-only checks against a Commerce instance";
  static override description =
    "Without <instance>, it checks the saved instance. A SaaS instance must be ready. A PaaS URL must be saved, as the selection or with an alias, since the checks send your aio login to it. A check the instance doesn't support is skipped. A failed check exits 1.";
  static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> <INSTANCE> --checks graphql,api",
  ];
  static override usage =
    "<%= command.id %> [INSTANCE] [--checks <value>...] [--json]";
  static override args = instanceArgs;
  static override flags = {
    ...commerceFlags.json,
    checks: Flags.string({
      description: "Run only these checks. All of them by default.",
      options: [...CHECKS],
      multiple: true,
      multipleNonGreedy: true,
      delimiter: ",",
    }),
  };

  override async run() {
    const { flags, input, output } = this;
    const selected: readonly string[] = flags.checks ?? CHECKS;
    const checks = CHECKS.filter((check) => selected.includes(check));

    const target = await resolveInstance(this.args.instance, {
      ccm: this.ccm,
      readOrg: this.readOrg,
      input,
      diagnostics: this.diagnostics,
      command: this.input.command,
    });

    if (target.source === "selector") {
      await requireSaved(target, this.readOrg);
    }

    if (target.tenant !== undefined) {
      requireReady(
        target.tenant,
        await instanceWord(target.baseUrl, this.readOrg, this.args.instance)
      );
    }

    if (target.source === "local" || target.source === "global") {
      output.context(
        instanceContext({
          name: target.tenant?.name,
          baseUrl: target.baseUrl,
          source: SOURCES[target.source],
        })
      );
    }

    const result = await runDoctor(
      { ...target, session: this.session, diagnostics: this.diagnostics },
      checks
    );

    output.checks(result.checks);

    return result.checks.some((check) => check.status === "failed")
      ? this.failWith(result)
      : result;
  }
}
