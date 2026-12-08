---
"@adobe/aio-cli-lib-commerce": minor
---

The main entry point exports `readToken`, for code that runs without a command, such as an oclif hook. `/output` exports `formatCommand`, which joins a command's words into a line a shell runs as is. A placeholder such as `<instance>` stays unquoted, in next steps too.

`this.input.require` takes the values the command found invalid as a second argument. It fails with `invalid-input`, exit 2, on a terminal too. The error names each invalid value with the values allowed where they are a list, and the missing inputs when no prompt can run.

`missing-input` and `invalid-input` name a positional as `<name>`, and the command they suggest adds it as an argument.

A table cell can be `{ text, token }` to show in that token's color, with the columns still aligned. `/output` exports the `Cell` type. A table on a terminal prints every cell in full and lets the terminal wrap a long line, and its columns stay aligned when a cell holds wide characters, such as Japanese. A table cell or a row value given as `{ text, href }`, and text printed with `this.output.print(text, href)`, is a hyperlink to `href` on a terminal known to show them, outside CI and without `NO_COLOR`; elsewhere it prints as plain text. A `--dry-run` shows the base URL of its target as one.

`this.output.next` prints a step the user can take next on stderr: a blank line, then its label and its command, with no guide line above them.

The first output after a prompt, on stdout or stderr, starts after one blank line.

The `details.service` of a `CommandError` can be copied into the details of a new one.

When the dot-env file can't be read or written, `invalid-project-file` keeps the system's reason, such as `permission denied (EACCES)`, without the file's path.

`commerceFlags.json` gives `--json` core's description in place of oclif's. A command spreads it next to `static enableJsonFlag = true`.
