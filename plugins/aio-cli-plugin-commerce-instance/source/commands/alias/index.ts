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

import { CommandError, commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { formatInstance } from "@adobe/aio-cli-lib-commerce/output";
import { text } from "@clack/prompts";
import { Args, Flags } from "@oclif/core";

import { InstanceCommand } from "#lib/instance/command";
import {
  aliasesOf,
  isAliasName,
  readAliases,
  removeAlias,
  saveAlias,
} from "#lib/instance/context/aliases";
import { selectorInstance } from "#lib/instance/context/resolve";
import { parseInstanceUrl } from "#lib/instance/context/url";
import { previewTarget } from "#lib/instance/preview";
import { linkUrl } from "#lib/instance/rows";

/** Name an instance on this computer, remove a name, or list the names. */
export default class Alias extends InstanceCommand<typeof Alias> {
  static override enableJsonFlag = true;
  static override summary =
    "Name a Commerce instance with an alias on this computer, or list the aliases";
  static override description =
    "Without arguments, it lists the aliases of the organization aio is logged in to, from aio's global config, without connecting. With <instance> and <name>, it saves the alias there, for that organization, without selecting the instance. The instance commands then take the alias wherever they take a base URL. With --remove, <instance> is the alias to remove and <name> is left out.";
  static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> <INSTANCE> <NAME>",
    "<%= config.bin %> <%= command.id %> <NAME> --remove",
  ];
  static override args = {
    instance: Args.string({
      description: "The instance's base URL, tenant id or alias.",
    }),
    name: Args.string({
      description:
        "The alias, made of letters, digits, dots, hyphens and underscores.",
    }),
  };
  static override flags = {
    ...commerceFlags.json,
    ...commerceFlags.dryRun,
    remove: Flags.boolean({ description: "Remove the alias <instance>." }),
  };

  override async run() {
    const { args, flags, input, output } = this;

    if (flags.remove) {
      if (args.instance === undefined || args.name !== undefined) {
        throw new CommandError({
          code: "invalid-usage",
          message: "--remove takes the alias to remove and nothing else.",
          next: [
            {
              label: "See the usage",
              command: ["aio", "commerce", "instance", "alias", "--help"],
            },
          ],
          exit: "usage",
        });
      }

      return await this.remove(args.instance);
    }

    if (args.instance === undefined) {
      return await this.list();
    }

    const selected = await selectorInstance(args.instance, {
      ccm: this.ccm,
      readOrg: this.readOrg,
      diagnostics: this.diagnostics,
      command: this.input.command,
    });

    const instance = parseInstanceUrl(selected.baseUrl);
    const { baseUrl } = instance;

    const named = formatInstance({
      ...instance,
      name: selected.name,
      aliases: await aliasesOf(baseUrl, this.readOrg),
    });

    const name =
      args.name ??
      (await input.ask(
        "name",
        async (io) =>
          await text({
            ...io,
            message: `Alias for ${named}?`,
            validate: (answer) =>
              isAliasName(answer ?? "")
                ? undefined
                : "Use letters, digits, dots, hyphens and underscores.",
          })
      ));

    if (!isAliasName(name)) {
      input.require({}, [{ input: "name", value: name }]);
    }

    if (flags["dry-run"]) {
      return this.preview({
        target: previewTarget(
          { orgId: await this.readSelectedOrg(), baseUrl },
          true
        ),
        changes: [
          {
            action: "alias",
            resource: "commerce.aliases",
            id: name,
            summary: `Would save ${name} as an alias of ${baseUrl}.`,
          },
        ],
      });
    }

    this.diagnostics.debug("Saving the alias", {
      alias: name,
      baseUrl,
      orgId: await this.readSelectedOrg(),
    });

    const { outcome, previous } = await saveAlias(name, baseUrl, this.readOrg);

    output.receipt(name, [
      ["Alias", name],
      ["Base URL", linkUrl(baseUrl)],
    ]);

    if (outcome === "updated") {
      output.log.warn(`${name} no longer names ${previous}.`);
    }

    return { outcome, alias: name, baseUrl, previous };
  }

  private async list() {
    const aliases = [...(await readAliases(this.readOrg))]
      .map(([name, baseUrl]) => ({ name, baseUrl }))
      .toSorted((a, b) => a.name.localeCompare(b.name));

    this.output.table(
      ["ALIAS", "BASE URL"],
      aliases.map(({ name, baseUrl }) => [name, linkUrl(baseUrl)])
    );

    if (aliases.length === 0) {
      this.output.log.info(`No aliases in ${await this.readSelectedOrg()}.`);
      this.output.next({
        label: "To add one, run",
        command: [
          "aio",
          "commerce",
          "instance",
          "alias",
          "<instance>",
          "<name>",
        ],
      });
    }

    return { aliases };
  }

  private async remove(name: string) {
    if (this.flags["dry-run"]) {
      const orgId = await this.readSelectedOrg();
      const aliases = await readAliases(this.readOrg);

      return this.preview({
        target: previewTarget({ orgId, baseUrl: aliases.get(name) }, true),
        changes: [
          {
            action: "remove",
            resource: "commerce.aliases",
            id: name,
            summary: `Would remove the alias ${name}.`,
          },
        ],
      });
    }

    this.diagnostics.debug("Removing the alias", {
      alias: name,
      orgId: await this.readSelectedOrg(),
    });

    const { outcome, baseUrl } = await removeAlias(name, this.readOrg);

    this.output.receipt(name, [
      ["Alias", name],
      ["Removed", outcome === "removed" ? (baseUrl ?? "") : "no such alias"],
    ]);

    return { outcome, alias: name, baseUrl };
  }
}
