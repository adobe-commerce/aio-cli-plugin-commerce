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

import path from "node:path";

import { commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { formatInstance } from "@adobe/aio-cli-lib-commerce/output";
import { Flags } from "@oclif/core";

import { instanceArgs, InstanceCommand } from "#lib/instance/command";
import {
  aliasesOf,
  instanceWord,
  isAliasName,
  saveAlias,
} from "#lib/instance/context/aliases";
import {
  askInstance,
  findInstance,
  selectorInstance,
} from "#lib/instance/context/resolve";
import { readInstanceEntry, setInstance } from "#lib/instance/context/store";
import { previewTarget } from "#lib/instance/preview";
import { linkUrl } from "#lib/instance/rows";

/** Save a URL-only global default, or preview the exact configuration change. */
export default class Use extends InstanceCommand<typeof Use> {
  static override aliases = ["commerce:instance:select"];
  static override enableJsonFlag = true;
  static override summary =
    "Select the Commerce instance that commands use when you don't name one";
  static override description =
    "It saves the instance in aio's global config. Without <instance>, it asks on a terminal. In a folder whose .aio selects an instance, commands use that one instead.";
  static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> <INSTANCE>",
    "<%= config.bin %> <%= command.id %> <INSTANCE> --alias <NAME>",
  ];
  static override args = instanceArgs;
  static override flags = {
    ...commerceFlags.json,
    ...commerceFlags.dryRun,
    alias: Flags.string({
      description:
        "Also save this alias for the instance, as aio commerce instance alias does.",
    }),
  };

  override async run() {
    const { args, flags, input, output } = this;

    if (flags.alias !== undefined && !isAliasName(flags.alias)) {
      input.require({}, [{ input: "alias", value: flags.alias }]);
    }

    const selected =
      args.instance === undefined
        ? undefined
        : await selectorInstance(args.instance, {
            ccm: this.ccm,
            readOrg: this.readOrg,
            diagnostics: this.diagnostics,
            command: this.input.command,
          });

    const target =
      selected === undefined
        ? await askInstance({
            ccm: this.ccm,
            readOrg: this.readOrg,
            input,
            diagnostics: this.diagnostics,
          })
        : await findInstance(selected.baseUrl, {
            ccm: this.ccm,
            diagnostics: this.diagnostics,
            readOrg: this.readOrg,
          });

    if (flags["dry-run"]) {
      return this.preview({
        target: previewTarget(target, true),
        changes: [
          {
            action: "select",
            resource: "commerce.instance",
            summary: `Would save ${target.baseUrl} as the default instance.`,
          },
          ...(flags.alias === undefined
            ? []
            : [
                {
                  action: "alias",
                  resource: "commerce.aliases",
                  id: flags.alias,
                  summary: `Would save ${flags.alias} as an alias of ${target.baseUrl}.`,
                },
              ]),
        ],
      });
    }

    this.diagnostics.debug("Saving the selection", {
      baseUrl: target.baseUrl,
      orgId: target.orgId,
    });

    const { outcome, instance, previous } = setInstance(target);

    let movedFrom: string | null = null;

    if (flags.alias !== undefined) {
      this.diagnostics.debug("Saving the alias", {
        alias: flags.alias,
        baseUrl: instance.baseUrl,
        orgId: instance.orgId,
      });

      const aliased = await saveAlias(
        flags.alias,
        instance.baseUrl,
        this.readOrg
      );

      movedFrom = aliased.outcome === "updated" ? aliased.previous : null;
    }

    output.receipt(instance.baseUrl, [
      ["Selected", target.tenant?.name ?? instance.baseUrl],
      ["Base URL", linkUrl(instance.baseUrl)],
      ["Type", instance.type],
      ...(flags.alias === undefined ? [] : [["Alias", flags.alias] as const]),
      ["Organization", instance.orgId],
      ["Previous", await this.namePrevious(outcome, previous)],
    ]);

    if (movedFrom !== null) {
      output.log.warn(`${flags.alias} no longer names ${movedFrom}.`);
    }

    const local = readInstanceEntry("local");
    const overridden = local !== null && local.baseUrl !== instance.baseUrl;

    if (overridden) {
      const named = formatInstance({
        ...local,
        aliases: await aliasesOf(local.baseUrl, this.readOrg),
      });

      output.log.warn(
        `Commands run in this folder keep using ${named}, which ${path.join(process.cwd(), ".aio")} selects.`
      );
    }

    // In this folder a bare doctor would check the .aio's instance, so name the selected one.
    output.next({
      label: "To check that it answers, run",
      command: [
        "aio",
        "commerce",
        "instance",
        "doctor",
        ...(overridden
          ? [await instanceWord(instance.baseUrl, this.readOrg, args.instance)]
          : []),
      ],
    });

    return { outcome, instance, previous };
  }

  /** The Previous row: the instance selected before, named as messages name it. */
  private async namePrevious(
    outcome: "selected" | "unchanged",
    previous: ReturnType<typeof readInstanceEntry>
  ) {
    if (outcome === "unchanged") {
      return "unchanged";
    }

    return previous === null
      ? "none"
      : formatInstance({
          ...previous,
          aliases: await aliasesOf(previous.baseUrl, this.readOrg),
        });
  }
}
