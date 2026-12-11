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

import { setTimeout } from "node:timers/promises";

import { CommerceCommand, commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { emphasize, formatList } from "@adobe/aio-cli-lib-commerce/output";
import { Flags } from "@oclif/core";

/** Prints its result with the renderer `--view` names. */
export class Report extends CommerceCommand<typeof Report> {
  static override id = "report";
  static override enableJsonFlag = true;
  static override flags = {
    ...commerceFlags.json,
    view: Flags.string({
      options: [
        "table",
        "empty-table",
        "url-table",
        "state-table",
        "rows",
        "checks",
        "passed-checks",
        "unsorted-checks",
        "long-check",
        "receipt",
        "markup",
        "printed-id",
        "list",
        "spinner",
        "log",
      ],
      required: true,
    }),
  };

  override async run() {
    const { output } = this;

    switch (this.flags.view) {
      case "table": {
        output.table(
          ["NAME", "STATE", "NOTES"],
          [
            [
              "alpha",
              { text: "READY", token: "success" },
              "word ".repeat(20).trim(),
            ],
            [
              `beta\u001B[31m${String.fromCodePoint(0x20_2e)}`,
              "IN_PROGRESS",
              "short",
            ],
            [
              { text: "帝国ホテル", href: "https://hotel.example.jp" },
              "READY",
              "Tokyo",
            ],
          ]
        );

        break;
      }

      case "url-table": {
        output.table(
          ["NAME", "BASE URL", "NOTES"],
          [
            [
              "alpha",
              "https://na1.api.commerce.adobe.com/tenant-code-0123456789abc",
              "word ".repeat(8).trim(),
            ],
          ]
        );

        break;
      }

      case "state-table": {
        output.table(
          ["NAME", "STATE", "EXTENSION ID", "BASE URL"],
          [
            [
              "alpha",
              "IN_PROGRESS",
              "4f1c2d3e-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
              "https://na1.api.commerce.adobe.com/tenant-code-0123456789abcdefghijklm",
            ],
          ]
        );

        break;
      }

      case "empty-table": {
        output.table(["NAME", "STATE"], []);

        break;
      }

      case "rows": {
        output.rows(
          [
            ["Name", "alpha"],
            [
              "Base URL",
              { text: "https://a.example.com", href: "https://a.example.com" },
            ],
          ],
          [],
          [["Experience URL", "first\nsecond"]]
        );

        output.print("Docs", "https://docs.example.com");

        break;
      }

      case "checks": {
        output.checks([
          {
            name: "drift",
            label: "Drift",
            group: "Project files",
            status: "failed",
            message: ["2 files differ", "  one.yaml", "  two.yaml"].join("\n"),
            remediation: "Run sync.",
            fix: { command: ["aio", "thing", "sync"] },
          },
          {
            name: "key",
            label: "Key",
            group: "Project files",
            status: "failed",
            message: "the key is missing",
            next: [
              {
                label: "Set one up",
                command: ["aio", "thing", "key", "setup"],
              },
              {
                label: "Check it again.",
                command: ["aio", "thing", "key", "doctor"],
              },
            ],
          },
          {
            name: "loader",
            label: "Loader",
            group: "Project files",
            status: "warning",
            message: "uses an old loader",
            fix: {
              label: "Update it",
              command: ["aio", "thing", "sync"],
            },
          },
          {
            name: "api",
            label: "API",
            group: "Services",
            status: "failed",
            message: "401 Unauthorized",
            possibleCauses: ["Does your login have access to the service?"],
            remediation: "If it doesn't, ask for access.",
            durationMs: 95,
          },
          {
            name: "graphql",
            label: "GraphQL",
            group: "Services",
            status: "passed",
            message: "answered in 180 ms",
            durationMs: 180,
          },
          {
            name: "lifecycle",
            label: "ライフサイクル",
            group: "Services",
            status: "skipped",
            message: "the thing is not set up",
          },
        ]);

        return this.failWith({ failed: 3 });
      }

      case "unsorted-checks": {
        output.checks([
          {
            name: "a",
            label: "alpha",
            group: "G",
            status: "passed",
            message: "fine",
          },
          {
            name: "b",
            label: "beta",
            group: "G",
            status: "warning",
            message: "old",
          },
          {
            name: "c",
            label: "gamma",
            group: "G",
            status: "passed",
            message: "fine",
          },
          {
            name: "d",
            label: "delta",
            group: "G",
            status: "failed",
            message: "broken",
          },
        ]);

        return this.failWith({ failed: 1 });
      }

      case "passed-checks": {
        output.checks([
          { name: "graphql", status: "passed" },
          { name: "api", status: "passed", message: "answered in 95 ms" },
        ]);

        break;
      }

      case "long-check": {
        output.checks([
          {
            name: "updates",
            status: "warning",
            message:
              "the tool is behind its latest version, and some features need the latest version of the tool",
            next: [
              {
                label:
                  "Update it to the latest version, which the new features need",
                command: ["npm", "install", "--global", "the-tool@latest"],
              },
            ],
          },
        ]);

        break;
      }

      case "receipt": {
        output.receipt("t-1", [["Created", "t-1"]]);

        break;
      }

      case "markup": {
        output.log.info(
          [
            "Run `--name` or this:",
            "`aio thing list`",
            "When the thing shows no state yet after a few minutes, run `aio thing get --follow` and wait.",
            `Thing ${emphasize("t-1")} runs ${emphasize("1.4.0")}.`,
          ].join("\n")
        );

        break;
      }

      case "printed-id": {
        output.print(`r-1 ${emphasize("1.4.0")}`);

        break;
      }

      case "list": {
        output.log.info(
          ["Files:", formatList(["word ".repeat(40).trim(), "short"])].join(
            "\n"
          )
        );

        break;
      }

      case "spinner": {
        await output.spinner("Reading", async (phase) => {
          phase("Checking the thing");

          await setTimeout(200);
        });

        output.print("printed");

        break;
      }

      default: {
        output.log.info("logged", { possibleCauses: ["Is it the right id?"] });
        output.context([["Thing", "t-1"]]);

        output.next({
          label: "Check it",
          command: ["aio", "thing", "doctor"],
        });

        output.print("printed");
      }
    }

    return { view: this.flags.view };
  }
}
