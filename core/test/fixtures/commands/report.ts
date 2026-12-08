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
import { formatList } from "@adobe/aio-cli-lib-commerce/output";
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
        "rows",
        "checks",
        "passed-checks",
        "receipt",
        "markup",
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
          ],
          { text: "*", marked: [false, true, false] }
        );

        break;
      }

      case "rows": {
        output.rows([
          ["Name", "alpha"],
          [
            "Base URL",
            { text: "https://a.example.com", href: "https://a.example.com" },
          ],
          ["Notes", "first\nsecond"],
        ]);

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
            message: [
              "2 files differ",
              "  app.config.yaml",
              "  install.yaml",
            ].join("\n"),
            remediation: "Run sync.",
            fix: { command: ["aio", "commerce", "app", "sync"] },
          },
          {
            name: "encryption-key",
            label: "Encryption",
            group: "Project files",
            status: "failed",
            message: "the key is missing",
            next: [
              {
                label: "Set one up",
                command: [
                  "aio",
                  "commerce",
                  "app",
                  "config",
                  "encryption",
                  "setup",
                ],
              },
              {
                label: "Check it again.",
                command: [
                  "aio",
                  "commerce",
                  "app",
                  "config",
                  "encryption",
                  "doctor",
                ],
              },
            ],
          },
          {
            name: "webpack",
            label: "Webpack",
            group: "Project files",
            status: "warning",
            message: "uses an old loader",
            fix: {
              label: "Update it",
              command: ["aio", "commerce", "app", "sync"],
            },
          },
          {
            name: "api",
            label: "API",
            group: "Services",
            status: "failed",
            message: "401 Unauthorized",
            remediation:
              "Check that your aio login has access to this instance.",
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
            message: "the app is not installed",
          },
        ]);

        return this.failWith({ failed: 3 });
      }

      case "passed-checks": {
        output.checks([
          { name: "graphql", status: "passed" },
          { name: "api", status: "passed", message: "answered in 95 ms" },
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
            "`aio commerce instance list`",
            "When the instance shows no state yet, run `aio commerce instance get --follow` and wait.",
          ].join("\n")
        );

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
          phase("Checking the association");

          await setTimeout(200);
        });

        output.print("printed");

        break;
      }

      default: {
        output.log.info("logged");

        output.next({
          label: "Check it",
          command: ["aio", "commerce", "instance", "doctor"],
        });

        output.print("printed");
      }
    }

    return { view: this.flags.view };
  }
}
