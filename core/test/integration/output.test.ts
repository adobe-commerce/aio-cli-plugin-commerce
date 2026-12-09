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

import {
  formatCommand,
  formatInstance,
  formatList,
} from "@adobe/aio-cli-lib-commerce/output";
import { createCommandRunner } from "@adobe/aio-cli-lib-commerce/testing";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { Report } from "#test/fixtures/commands/report";

const runCommand = createCommandRunner({
  root: new URL("../..", import.meta.url),
});

const CYAN = "\u001B[36m";
const MAGENTA = "\u001B[35m";
const GREEN = "\u001B[32m";
const BOLD = "\u001B[1m";
const BOLD_OFF = "\u001B[22m";
const DEFAULT_COLOR = "\u001B[39m";
const RIGHT_TO_LEFT_OVERRIDE = String.fromCodePoint(0x20_2e);

describe("the output", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("prints a table with a header, columns aligned by display width and a cell too wide for the terminal wrapped inside its column, and tab-separated full rows without one elsewhere", async () => {
    const terminal = await runCommand(Report, ["--view=table"], {
      stdoutTerminal: true,
    });

    const piped = await runCommand(Report, ["--view=table"]);

    expect(terminal.stdout).toBe(
      [
        "NAME        STATE        NOTES",
        "alpha       READY        word word word word word word word word word word word",
        "                         word word word word word word word word word",
        "beta        IN_PROGRESS  short",
        "帝国ホテル  READY        Tokyo",
        "",
      ].join("\n")
    );

    expect(piped.stdout).toBe(
      [
        "alpha\tREADY\tword word word word word word word word word word word word word word word word word word word word",
        "beta\tIN_PROGRESS\tshort",
        "帝国ホテル\tREADY\tTokyo",
        "",
      ].join("\n")
    );
  });

  it("keeps a URL cell whole when the table narrows to the terminal, and wraps the other cells", async () => {
    const run = await runCommand(Report, ["--view=url-table"], {
      stdoutTerminal: true,
    });

    expect(run.stdout).toBe(
      [
        `NAME   BASE URL${" ".repeat(54)}NOTES`,
        "alpha  https://na1.api.commerce.adobe.com/tenant-code-0123456789abc  word word",
        `${" ".repeat(69)}word word`,
        `${" ".repeat(69)}word word`,
        `${" ".repeat(69)}word word`,
        "",
      ].join("\n")
    );
  });

  it("keeps a word and an id of a narrowed table whole, and leaves a table that can't narrow enough to the terminal", async () => {
    const run = await runCommand(Report, ["--view=state-table"], {
      stdoutTerminal: true,
    });

    expect(run.stdout).toBe(
      [
        "NAME   STATE        EXTENSION ID                          BASE URL",
        "alpha  IN_PROGRESS  4f1c2d3e-5a6b-4c7d-8e9f-0a1b2c3d4e5f  https://na1.api.commerce.adobe.com/tenant-code-0123456789abcdefghijklm",
        "",
      ].join("\n")
    );
  });

  it("prints nothing for a table with no rows, on a terminal and elsewhere", async () => {
    const terminal = await runCommand(Report, ["--view=empty-table"], {
      stdoutTerminal: true,
    });

    const piped = await runCommand(Report, ["--view=empty-table"]);

    expect(terminal.stdout).toBe("");

    expect(piped.stdout).toBe("");
  });

  it("links a table cell, a row value and printed text to their URLs on a terminal that shows hyperlinks, and prints them plain elsewhere", async () => {
    vi.stubEnv("TERM_PROGRAM", "WezTerm");

    vi.stubEnv("CI", undefined);

    const table = await runCommand(Report, ["--view=table"], {
      stdoutTerminal: true,
    });

    const rows = await runCommand(Report, ["--view=rows"], {
      stdoutTerminal: true,
    });

    const piped = await runCommand(Report, ["--view=table"]);

    expect(table.rawStdout).toContain(
      "\u001B]8;;https://hotel.example.jp\u0007帝国ホテル\u001B]8;;\u0007  READY"
    );

    expect(rows.rawStdout).toContain(
      "\u001B]8;;https://a.example.com\u0007https://a.example.com\u001B]8;;\u0007"
    );

    expect(rows.rawStdout).toContain(
      "\u001B]8;;https://docs.example.com\u0007Docs\u001B]8;;\u0007\n"
    );

    expect(piped.rawStdout).toContain("帝国ホテル\tREADY");
  });

  it("prints labeled rows on stdout, in groups after a blank line, with every value in one column", async () => {
    const run = await runCommand(Report, ["--view=rows"]);

    expect(run.stdout).toBe(
      [
        `Name${" ".repeat(12)}alpha`,
        `Base URL${" ".repeat(8)}https://a.example.com`,
        "",
        "Experience URL  first",
        `${" ".repeat(16)}second`,
        "Docs",
        "",
      ].join("\n")
    );
  });

  it("prints each check on one line with the commands that help a failed check or a warning, in groups, then counts each status and the fixable checks", async () => {
    const run = await runCommand(Report, ["--view=checks"]);

    expect(run.exitCode).toBe(1);

    expect(run.stdout).toBe(
      [
        "Project files",
        "✖ Drift           2 files differ",
        "                    one.yaml",
        "                    two.yaml",
        "                  Fix with aio thing sync",
        "✖ Key             the key is missing",
        "                  Set one up with aio thing key setup",
        "                  Check it again with aio thing key doctor",
        "",
        "! Loader          uses an old loader",
        "                  Update it with aio thing sync",
        "",
        "Services",
        "✖ API             401 Unauthorized",
        "                  Does your login have access to the service?",
        "                  If it doesn't, ask for access.",
        "",
        "✔ GraphQL         answered in 180 ms",
        "",
        "– ライフサイクル  skipped, the thing is not set up",
        "",
        "3 failed, 1 passed, 1 warning, 1 skipped. 2 can be fixed with aio thing sync.",
        "",
      ].join("\n")
    );
  });

  it("sorts the checks of a group by result, failed first, with a blank line between results", async () => {
    const run = await runCommand(Report, ["--view=unsorted-checks"]);

    expect(run.stdout).toBe(
      [
        "G",
        "✖ delta  broken",
        "",
        "! beta   old",
        "",
        "✔ alpha  fine",
        "✔ gamma  fine",
        "",
        "1 failed, 2 passed, 1 warning.",
        "",
      ].join("\n")
    );
  });

  it("wraps a long check line under its finding's column, keeping a command whole", async () => {
    const run = await runCommand(Report, ["--view=long-check"]);

    expect(run.stdout.split("\n").slice(0, 4)).toStrictEqual([
      "! updates  the tool is behind its latest version, and some features need the",
      "           latest version of the tool",
      "           Update it to the latest version, which the new features need with",
      "           npm install --global the-tool@latest",
    ]);
  });

  it("says when every check passed", async () => {
    const run = await runCommand(Report, ["--view=passed-checks"]);

    expect(run.stdout).toBe(
      [
        "✔ graphql",
        "✔ api      answered in 95 ms",
        "",
        "All 2 checks passed.",
        "",
      ].join("\n")
    );
  });

  it("hands the result of a failed run to --json with exit 1", async () => {
    const run = await runCommand(Report, ["--view=checks", "--json"]);

    expect(run.exitCode).toBe(1);

    expect(run.json).toStrictEqual({ failed: 3 });
  });

  it("prints a receipt's rows on a terminal and only the id elsewhere", async () => {
    const terminal = await runCommand(Report, ["--view=receipt"], {
      stdoutTerminal: true,
    });

    const piped = await runCommand(Report, ["--view=receipt"]);

    expect(terminal.stdout).toMatch(/^Created\s+t-1\n$/u);

    expect(piped.stdout).toBe("t-1\n");
  });

  it("keeps human messages on stderr, with their possible causes under them and no guide line above them outside a flow, and out of --json", async () => {
    const human = await runCommand(Report, ["--view=log"]);

    const json = await runCommand(Report, ["--view=log", "--json"]);

    expect(human.stdout).toBe("printed\n");

    expect(human.stderr).toMatch(/logged\n\W*Is it the right id\?\n/u);

    expect(human.stderr).not.toMatch(/^│$/mu);

    expect(json.stderr).toBe("");

    expect(json.json).toStrictEqual({ view: "log" });
  });

  it("never prints two blank lines in a row between a message, context rows and a next step, and one before a result after them", async () => {
    const run = await runCommand(Report, ["--view=log"]);

    expect(run.stderr).not.toContain("\n\n\n");

    expect(run.stderr).toMatch(/\S\n\n$/u);
  });

  it("prints a next step after a blank line, with no guide line above it", async () => {
    const run = await runCommand(Report, ["--view=log"]);
    const lines = run.stderr.split("\n");

    const command = lines.findIndex((line) =>
      line.endsWith("aio thing doctor")
    );

    expect(lines[command - 2]).toBe("");
  });

  it("shows a command on its own line without backticks", async () => {
    const run = await runCommand(Report, ["--view=markup"]);

    expect(run.stderr).toMatch(/^\W*aio thing list$/mu);
  });

  it("paints a command inside a line without its backticks where colors show, and keeps it whole when the line wraps", async () => {
    const run = await runCommand(Report, ["--view=markup"]);

    expect(run.rawStderr).toContain(
      `Run ${CYAN}--name${DEFAULT_COLOR} or this:`
    );

    expect(run.rawStderr).toContain(
      `${CYAN}aio thing get --follow${DEFAULT_COLOR}`
    );
  });

  it("keeps the backticks of a command inside a line where colors don't show, and keeps it whole when the line wraps", async () => {
    vi.stubEnv("FORCE_COLOR", undefined);

    const run = await runCommand(Report, ["--view=markup"]);

    expect(run.rawStderr).toContain("Run `--name` or this:");

    expect(run.rawStderr).toContain("`aio thing get --follow`");
  });

  it("shows an emphasized id in a message in bold where colors show, and plain where they don't", async () => {
    const colored = await runCommand(Report, ["--view=markup"]);

    vi.stubEnv("FORCE_COLOR", undefined);

    const plain = await runCommand(Report, ["--view=markup"]);

    expect(colored.rawStderr).toContain(`${BOLD}t-1${BOLD_OFF}`);

    expect(colored.rawStderr).toContain(`${BOLD}1.4.0${BOLD_OFF}`);

    expect(plain.rawStderr).toMatch(/ t-1 .* 1\.4\.0\./u);
  });

  it("prints an emphasized id on stdout in bold on a color terminal, and plain off a terminal", async () => {
    const terminal = await runCommand(Report, ["--view=printed-id"], {
      stdoutTerminal: true,
    });

    vi.stubEnv("FORCE_COLOR", undefined);

    const piped = await runCommand(Report, ["--view=printed-id"]);

    expect(terminal.rawStdout).toBe(`r-1 ${BOLD}1.4.0${BOLD_OFF}\n`);

    expect(piped.rawStdout).toBe("r-1 1.4.0\n");
  });

  it("wraps a list item under its own indent", async () => {
    const run = await runCommand(Report, ["--view=list"]);

    const columns = run.stderr
      .split("\n")
      .filter((line) => line.includes("word"))
      .map((line) => line.indexOf("word"));

    expect(columns.length).toBeGreaterThan(1);

    expect(new Set(columns).size).toBe(1);
  });

  describe("spinner", () => {
    it("names the phase on stderr on a terminal, and keeps stdout for the result", async () => {
      vi.stubEnv("CI", undefined);

      const run = await runCommand(Report, ["--view=spinner"], {
        terminal: true,
      });

      expect(run.stderr).toContain("Checking the thing");

      expect(run.stdout).toBe("printed\n");
    });

    it.each([
      ["no terminal", [], {}],
      ["--json", ["--json"], { terminal: true }],
    ])("shows nothing with %s", async (_case, argv: string[], options) => {
      vi.stubEnv("CI", undefined);

      const run = await runCommand(
        Report,
        ["--view=spinner", ...argv],
        options
      );

      expect(run.stderr).toBe("");
    });
  });

  it("quotes each word of a command that a shell would split or expand, and leaves placeholders as they are", () => {
    expect(
      formatCommand([
        "aio",
        "create",
        "<name>",
        "--name",
        "my app",
        "it's",
        "",
        "--x=a/b",
        "<a b>",
      ])
    ).toBe(
      String.raw`aio create <name> --name 'my app' 'it'\''s' '' --x=a/b '<a b>'`
    );
  });

  describe("instances", () => {
    it("names an instance by its alias, else its name, with its tenant id or base URL, else by its base URL", () => {
      const saas =
        "https://na1-sandbox.api.commerce.adobe.com/Hr4Q7QBoPtQF3U13Zn8qNE";

      const paas = "https://shop.example.com";

      expect(
        formatInstance({
          baseUrl: saas,
          tenantId: "Hr4Q7QBoPtQF3U13Zn8qNE",
          name: "Playground Ivan (Sandbox)",
          aliases: ["sandbox-playground", "play"],
        })
      ).toBe("sandbox-playground (Hr4Q7QBoPtQF3U13Zn8qNE)");

      expect(formatInstance({ baseUrl: paas, aliases: ["shop"] })).toBe(
        "shop (https://shop.example.com)"
      );

      expect(
        formatInstance({
          baseUrl: saas,
          tenantId: "Hr4Q7QBoPtQF3U13Zn8qNE",
          name: "Playground Ivan (Sandbox)",
        })
      ).toBe("Playground Ivan (Sandbox) (Hr4Q7QBoPtQF3U13Zn8qNE)");

      expect(formatInstance({ baseUrl: paas })).toBe(
        "https://shop.example.com"
      );
    });
  });

  describe("lists", () => {
    it("puts each item on an indented line, with its line breaks as spaces", () => {
      expect(formatList(["a.ts", "first\nsecond"])).toBe(
        ["  a.ts", "  first second"].join("\n")
      );
    });

    it("counts the items past the limit on one line", () => {
      expect(formatList(["a", "b", "c", "d"], { limit: 2 })).toBe(
        ["  a", "  b", "  and 2 more"].join("\n")
      );
    });

    it("shows every item when they fit the limit", () => {
      expect(formatList(["a", "b"], { limit: 2 })).toBe(
        ["  a", "  b"].join("\n")
      );
    });
  });

  describe("colors", () => {
    it("paints a command line in the command color where colors are forced", async () => {
      const run = await runCommand(Report, ["--view=markup"]);

      expect(run.rawStderr).toContain(`${CYAN}aio thing list`);
    });

    it("takes the command color from the commerce key of aio's theme", async () => {
      const run = await runCommand(Report, ["--view=markup"], {
        theme: { commerce: { command: "magenta" } },
      });

      expect(run.rawStderr).toContain(`${MAGENTA}aio thing list`);
    });

    it("prints no color off a terminal", async () => {
      vi.stubEnv("FORCE_COLOR", undefined);

      const run = await runCommand(Report, ["--view=markup"]);

      expect(run.rawStderr).toBe(run.stderr);
    });

    it("prints no color on a terminal with NO_COLOR", async () => {
      vi.stubEnv("FORCE_COLOR", undefined);

      vi.stubEnv("NO_COLOR", "1");

      const run = await runCommand(Report, ["--view=markup"], {
        terminal: true,
      });

      expect(run.rawStderr).toBe(run.stderr);
    });

    it("leaves the command uncolored with AIO_DISABLE_THEME", async () => {
      vi.stubEnv("AIO_DISABLE_THEME", "true");

      const run = await runCommand(Report, ["--view=markup"]);

      expect(run.rawStderr).not.toContain(`${CYAN}aio thing list`);
    });

    it("paints a table cell in its token's color, without its padding", async () => {
      const run = await runCommand(Report, ["--view=table"], {
        stdoutTerminal: true,
      });

      expect(run.rawStdout).toContain(
        `alpha       ${GREEN}READY${DEFAULT_COLOR}        word`
      );
    });

    it("strips escape sequences and bidi marks from values a service sent", async () => {
      const run = await runCommand(Report, ["--view=table"], {
        stdoutTerminal: true,
      });

      expect(run.rawStdout).not.toContain("\u001B[31m");

      expect(run.rawStdout).not.toContain(RIGHT_TO_LEFT_OVERRIDE);
    });
  });
});
