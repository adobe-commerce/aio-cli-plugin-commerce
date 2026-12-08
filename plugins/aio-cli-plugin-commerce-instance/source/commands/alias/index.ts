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
import { text } from "@clack/prompts";
import { Args, Flags } from "@oclif/core";

import { getOrgId } from "#lib/auth/session";
import { InstanceCommand } from "#lib/instance/command";
import {
  isAliasName,
  readAliases,
  removeAlias,
  saveAlias,
} from "#lib/instance/context/aliases";
import { selectorUrl } from "#lib/instance/context/resolve";
import { parseInstanceUrl } from "#lib/instance/context/url";
import { previewTarget } from "#lib/instance/preview";
import { linkUrl } from "#lib/instance/rows";

/** Name an instance on this computer, or remove a name. */
export default class Alias extends InstanceCommand<typeof Alias> {
  static override enableJsonFlag = true;
  static override summary =
    "Name a Commerce instance with an alias on this computer";
  static override description =
    "It saves the alias in aio's global config, for the organization aio is logged in to, without selecting the instance. The instance commands then take the alias wherever they take a base URL. With --remove, <instance> is the alias to remove and <name> is left out.";
  static override examples = [
    "<%= config.bin %> <%= command.id %> <INSTANCE> <NAME>",
    "<%= config.bin %> <%= command.id %> <NAME> --remove",
  ];
  static override args = {
    instance: Args.string({
      description: "The instance's base URL, tenant id or alias.",
      required: true,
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
      if (args.name !== undefined) {
        throw new CommandError({
          code: "invalid-usage",
          message: "--remove takes only the alias to remove.",
          next: [
            {
              label: "See the usage",
              command: ["aio", "commerce", "instance", "alias", "--help"],
            },
          ],
          exit: "usage",
        });
      }

      return this.remove(args.instance);
    }

    const { baseUrl } = parseInstanceUrl(
      await selectorUrl(args.instance, {
        session: this.session,
        diagnostics: this.diagnostics,
        command: this.words,
      })
    );

    const name =
      args.name ??
      (await input.ask(
        "name",
        async (io) =>
          await text({
            ...io,
            message: `Alias for ${baseUrl}?`,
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
        target: previewTarget({ baseUrl }, true),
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
      orgId: getOrgId(),
    });

    const { outcome, previous } = saveAlias(name, baseUrl);

    output.receipt(name, [
      ["Alias", name],
      ["Base URL", linkUrl(baseUrl)],
      [
        "Previous",
        outcome === "unchanged" ? "unchanged" : (previous ?? "none"),
      ],
    ]);

    return { outcome, alias: name, baseUrl, previous };
  }

  private remove(name: string) {
    if (this.flags["dry-run"]) {
      return this.preview({
        target: previewTarget({ baseUrl: readAliases().get(name) }, true),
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
      orgId: getOrgId(),
    });

    const { outcome, baseUrl } = removeAlias(name);

    this.output.receipt(name, [
      ["Alias", name],
      ["Removed", outcome === "removed" ? (baseUrl ?? "") : "no such alias"],
    ]);

    return { outcome, alias: name, baseUrl };
  }
}
