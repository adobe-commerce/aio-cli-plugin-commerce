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

import { createCommandRunner } from "@adobe/aio-cli-lib-commerce/testing";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { Careless } from "#test/fixtures/commands/careless";
import { Create } from "#test/fixtures/commands/create";
import { Echo } from "#test/fixtures/commands/echo";
import { Remove } from "#test/fixtures/commands/remove";

const runCommand = createCommandRunner({
  root: new URL("../..", import.meta.url),
});

const ENTER = "\r";
const CTRL_C = "\u0003";
const CTRL_D = "\u0004";

describe("prompts", () => {
  beforeEach(() => {
    vi.stubEnv("CI", undefined);

    return () => {
      vi.unstubAllEnvs();
    };
  });

  describe("confirm", () => {
    it.each([
      ["no terminal", [], {}],
      ["--json", ["--json"], { terminal: true }],
    ])(
      "offers the command's own next commands, then --dry-run and --yes, with exit 2 with %s",
      async (_case, argv: string[], options) => {
        const run = await runCommand(Remove, ["--json", ...argv], options);

        expect(run.exitCode).toBe(2);

        expect(run.json).toMatchObject({
          error: {
            code: "confirmation-required",
            next: [
              { argv: ["aio", "remove", "--plan", "plan-3"] },
              { argv: ["aio", "remove", "--dry-run"] },
              { argv: ["aio", "remove", "--yes"] },
            ],
            details: { planId: "plan-3", action: "delete", target: "alpha" },
          },
        });
      }
    );

    it("refuses with exit 2 on a terminal whose stdin is not one", async () => {
      const run = await runCommand(Remove, [], {
        terminal: true,
        stdoutTerminal: true,
        stdinTerminal: false,
        keys: `y${ENTER}`,
      });

      expect(run.exitCode).toBe(2);
      expect(run.stderr).toContain("aio remove --yes");
    });

    it("asks nothing in CI", async () => {
      vi.stubEnv("CI", "true");

      const run = await runCommand(Remove, ["--json"], {
        terminal: true,
        keys: `y${ENTER}`,
      });

      expect(run.json).toMatchObject({
        error: { code: "confirmation-required" },
      });
    });

    it("goes ahead with --yes and asks nothing", async () => {
      const run = await runCommand(Remove, ["--yes", "--json"]);

      expect(run.json).toStrictEqual({ removed: true });
    });

    it("goes ahead when the person answers yes", async () => {
      const run = await runCommand(Remove, [], {
        terminal: true,
        keys: `y${ENTER}`,
      });

      expect(run.exitCode).toBe(0);
    });

    it.each([
      ["takes the default No", ENTER],
      ["is interrupted", CTRL_C],
    ])(
      "ends with exit 130 and no document when the person %s",
      async (_case, keys) => {
        const run = await runCommand(Remove, [], { terminal: true, keys });

        expect(run).toMatchObject({
          exitCode: 130,
          stdout: "",
          launcherPrints: false,
        });
      }
    );

    it("goes ahead when the person types the name, with one blank line before the next step", async () => {
      const run = await runCommand(Remove, ["--severe"], {
        terminal: true,
        keys: `alpha${ENTER}`,
      });

      expect(run.exitCode).toBe(0);

      expect(run.stderr).toMatch(/alpha\n\n\S/u);
    });

    it("refuses a command that confirms without declaring --yes", async () => {
      const run = await runCommand(Careless, ["--json"]);

      expect(run.json).toMatchObject({
        error: { code: "unexpected-error" },
      });
    });
  });

  describe("--dry-run", () => {
    it("previews without asking, with the command's own fields", async () => {
      const run = await runCommand(Remove, ["--dry-run", "--json"]);

      expect(run.json).toMatchObject({
        dryRun: true,
        target: { instance: { id: "t-1" } },
        changes: [{ action: "delete", id: "t-1", irreversible: true }],
      });
    });

    it("prints the organization and the instance's base URL on stdout", async () => {
      const run = await runCommand(Remove, ["--dry-run"]);

      expect(run.stdout).toContain("org@AdobeOrg");

      expect(run.stdout).toContain("https://a.example.com");
    });

    it("prints the file of a change to local files, then the change, its rows and the note, one blank line apart", async () => {
      const run = await runCommand(Remove, [
        "--dry-run",
        "--file=/tmp/things.yaml",
      ]);

      expect(run.stdout).toBe(
        [
          "File            /tmp/things.yaml",
          "",
          "Would remove alpha.",
          "",
          "Entry           alpha",
          "",
          "Only the file was checked.",
          "",
        ].join("\n")
      );
    });

    it("names the folder of a change to a project's files, as folder under --json", async () => {
      const run = await runCommand(Remove, ["--dry-run", "--folder=/tmp/app"]);

      expect(run.stdout).toMatch(/^Folder\s+\/tmp\/app$/mu);

      const json = await runCommand(Remove, [
        "--dry-run",
        "--folder=/tmp/app",
        "--json",
      ]);

      expect(json.json).toMatchObject({ target: { folder: "/tmp/app" } });
    });
  });

  describe("inputs", () => {
    it("lists every missing input with exit 2 when no prompt can run, and counts a multi-value flag as given", async () => {
      const run = await runCommand(Create, ["--json", "--label=a"]);

      expect(run.exitCode).toBe(2);

      expect(run.json).toMatchObject({
        error: {
          code: "missing-input",
          details: { missing: ["target", "name", "region"] },
          next: [
            {
              argv: [
                "aio",
                "create",
                "--label=a",
                "<target>",
                "--name",
                "<name>",
                "--region",
                "<region>",
              ],
            },
            { argv: ["aio", "regions"] },
          ],
        },
      });
    });

    it("reports invalid values and missing inputs in one error with exit 2 when no prompt can run", async () => {
      const run = await runCommand(Create, [
        "--json",
        "--label=a",
        "--region=mars",
      ]);

      expect(run.exitCode).toBe(2);

      expect(run.json).toMatchObject({
        error: {
          code: "invalid-input",
          next: [{ argv: ["aio", "regions"] }],
          details: {
            missing: ["target", "name"],
            invalid: [
              { input: "region", value: "mars", allowed: ["eu", "na"] },
            ],
          },
        },
      });
    });

    it("takes a flag's options in any case", async () => {
      const run = await runCommand(Create, [
        "t",
        "--json",
        "--name=a",
        "--region=eu",
        "--label=a",
        "--size=LARGE",
        "--colors=Red,blue",
      ]);

      expect(run).toMatchObject({
        exitCode: 0,
        json: { size: "large", colors: ["red", "blue"] },
      });
    });

    it("reports every flag value outside its options in one error, as typed", async () => {
      const run = await runCommand(Create, [
        "t",
        "--json",
        "--name=a",
        "--region=eu",
        "--label=a",
        "--size=Huge",
        "--colors=red,Green,pink",
      ]);

      expect(run.exitCode).toBe(2);

      expect(run.json).toMatchObject({
        error: {
          code: "invalid-input",
          details: {
            invalid: [
              { input: "size", value: "Huge", allowed: ["small", "large"] },
              { input: "colors", value: "Green", allowed: ["red", "blue"] },
              { input: "colors", value: "pink", allowed: ["red", "blue"] },
            ],
          },
        },
      });
    });

    it("reports invalid values on a terminal before it asks for the missing inputs", async () => {
      const run = await runCommand(Create, ["--region=mars"], {
        terminal: true,
      });

      expect(run.exitCode).toBe(2);

      expect(run.stderr).toContain("--region");

      expect(run.stderr).not.toContain("--name");
    });

    it("asks for the inputs the flags don't give, with a blank line between the last answer and the result", async () => {
      const run = await runCommand(Create, ["--region=eu"], {
        terminal: true,
        keys: `alpha${ENTER}`,
      });

      expect(run).toMatchObject({ exitCode: 0, stdout: "alpha eu\n" });

      expect(run.stderr).toMatch(/alpha\n\n$/u);
    });

    it.each([
      ["Ctrl-C", CTRL_C],
      ["Ctrl-D", CTRL_D],
    ])(
      "ends with exit 130 when the person interrupts a prompt with %s",
      async (_key, keys) => {
        const run = await runCommand(Create, ["--region=eu"], {
          terminal: true,
          keys,
        });

        expect(run.exitCode).toBe(130);
      }
    );
  });

  describe("read", () => {
    it.each([
      ["one line", "value\n", "value"],
      [
        "several lines, keeping all but the last line ending",
        "a\nb\n\n",
        "a\nb\n",
      ],
      ["a Windows line ending", "value\r\n", "value"],
    ])("reads stdin to its end: %s", async (_case, stdin, value) => {
      const run = await runCommand(Echo, ["key", "-", "--json"], { stdin });

      expect(run.json).toStrictEqual({ key: "key", values: [value] });
    });

    it("fails with missing-input, exit 2, when stdin is a terminal", async () => {
      const run = await runCommand(Echo, ["key", "-", "--json"], {
        terminal: true,
      });

      expect(run.exitCode).toBe(2);
      expect(run.json).toMatchObject({
        error: { code: "missing-input", details: { missing: ["value"] } },
      });
    });
  });
});
