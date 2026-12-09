# @adobe/aio-cli-lib-commerce

What every `aio commerce` plugin shares: the base command and the rest of the code behind the [CLI conventions](../CONVENTIONS.md). The conventions say how commands behave; this file says how a plugin uses this package.

It holds primitives any plugin can use. Domain logic, such as instance selection or an app's setup, stays in its plugin.

## Entry points

The package exports five entry points, listed in its `package.json`. Each entry file names what it exports, and each export's JSDoc says what it does.

| Import | What it is for |
| --- | --- |
| `@adobe/aio-cli-lib-commerce` | The base command, the error a command reports, the shared flags, and what code outside a command needs to behave like one, such as an oclif hook: the token read, the diagnostics and the request logging. |
| `@adobe/aio-cli-lib-commerce/output` | The types of the command's output and of a check, and the formatters a plugin needs for text it builds itself, such as a list inside a message or a command line. |
| `@adobe/aio-cli-lib-commerce/process` | A detached process that outlives the command, such as a watcher. |
| `@adobe/aio-cli-lib-commerce/project` | Reading and editing an app project's files: staged edits, YAML, the package manager and installed packages, the dot-env file and aio's config by source. |
| `@adobe/aio-cli-lib-commerce/testing` | Helpers for a plugin's tests: running a command in the test's process with its output captured, failing the run when it writes anywhere else, and a temporary aio config with a login. It imports no test runner, so it works with any. |

A command gets the rest from the base class: its output, which writes results to stdout and messages, next steps and progress to stderr; its input, which prompts for missing values or fails with every missing and invalid one at once, and takes a flag's oclif `options` in any case, failing with every value outside them; the shared steps of the conventions, such as a confirmation, a `--dry-run` preview and following an operation; the token read; and the diagnostics. A plugin maps its service's errors to the command error in one place, with whether a request may succeed later and the service's own code, and a follow reports a retried error through that mapping too.

Diagnostics print with `--verbose` or `DEBUG`, with secrets masked. The base command logs the parsed input and a follow logs each state change. A plugin passes core's request hooks to its HTTP client to log each request and retry, and logs each step its command takes and the values it derives, with the values as fields, never in the message.

## Use it in a plugin

A plugin lists the package in `dependencies`, so its build keeps it external and npm installs it beside the plugin. The package's own dependencies, such as `@oclif/core` and `valibot`, come with it. The plugin declares only what it imports itself. In this repo the plugins depend on it with `workspace:^`, which pnpm publishes as a caret range; another repo uses a caret range from npm.

In this repo the package resolves to its TypeScript source. The published package has the build, one module per entry point, and `publishConfig.exports` points the exports there when it is packed.

A command extends the base command with its own class as the type argument. A plugin's own base class between core's and its commands declares `static override baseFlags = CommerceCommand.baseFlags;`. oclif builds a command's manifest entry from its parent classes only up to the first one that has no static properties of its own. Without that line, a class with statics below the plugin's base class, such as one that sets `enableJsonFlag`, cuts off `--verbose` from the help of every command that extends it.

## Colors

Core colors its output with named tokens: one for commands, one for each of success, warning and error, `info` for a settled state that needs nothing, `progress` for one still changing, `emphasis` for an id or a version in running text, and a muted one for labels and pending steps. `emphasize` marks an id or a version in a message, error, hint, check or a line `print` writes; it shows bold where the stream gets colors, plain elsewhere, and tables, rows and every `--json` document get it without the marks. Prompts draw the marks, so keep it out of a prompt's text. `statusCell` shows a status in a table in the color of its role, muted when the command has no role for it. Each defaults to a named ANSI color, or bold for `emphasis`, so it follows the terminal's palette. The style module defines the tokens and their defaults.

Users change them under the `commerce` key of aio's theme file, `theme.json` in aio's config folder (`~/.config/@adobe/aio-cli/theme.json`, or under `XDG_CONFIG_HOME` when it is set). A value is any color oclif's theme accepts, such as a named color or a hex value:

```json
{ "commerce": { "command": "magenta", "muted": "#888888" } }
```

There is no color off a terminal, with `NO_COLOR`, or with `AIO_DISABLE_THEME`. `FORCE_COLOR` forces color. Help output stays plain.
