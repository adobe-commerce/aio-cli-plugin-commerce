# @adobe/aio-cli-lib-commerce

What every `aio commerce` plugin shares: the base command and the rest of the code behind the [CLI conventions](CONVENTIONS.md). The conventions say how commands behave; this file says how a plugin uses this package.

It holds primitives any plugin can use. Domain logic, such as instance selection or an app's setup, stays in its plugin.

## Entry points

| Import | What it provides |
| --- | --- |
| `@adobe/aio-cli-lib-commerce` | `CommerceCommand`, the base command, with `CommandError`, the error a command reports, and `commerceFlags`, the shared flags. `readToken` and `createDiagnostics`, the token read and the diagnostics for code that runs without a command, such as an oclif hook. `createRequestHooks`, the ky hooks that log each request on the diagnostics. The types of the base command's members, for helpers outside the command class, and of an operation a command follows. |
| `@adobe/aio-cli-lib-commerce/output` | The types of the command's output and of a check, `formatList`, a list inside a message: indented lines, no glyphs, optionally cut to "and N more", and `formatCommand`, a command's words as a line a shell runs as is. |
| `@adobe/aio-cli-lib-commerce/process` | A detached process that outlives the command, such as a watcher, and the wait for the command that started it to exit. |
| `@adobe/aio-cli-lib-commerce/project` | Primitives that read and edit an app project's files: `ProjectDraft` (staged edits, written on `commit()`), YAML nodes, the package manager and installed packages, the dot-env file and aio's config by source. |

A command gets the rest from the base class:

- `this.output` prints. `print`, `table`, `rows`, `checks` and `receipt` write results to stdout. `log.*` and `context` write messages to stderr, `next` writes a step the user can take next there, and `spinner` shows the phase of slow work on a terminal.
- `this.input` prompts for missing input. `require` fails at once with every invalid value the command found and, when no prompt can run, every missing flag and positional. `ask` runs a clack prompt on the command's streams. `interactive` says whether a prompt can run.
- `this.confirm(step)` confirms a destructive step, `this.preview(preview)` prints and returns a `--dry-run`, and `this.follow(operation)` follows an asynchronous operation. Its `read` passes the options it receives to its ky request, so ky retries a failing request and the progress shows each retry. A background process that follows passes `BACKGROUND_RETRY` as the operation's `retry`.
- `this.readToken()` reads the user's token from aio's login. `readToken({ login: false })` fails with `not-logged-in` instead of starting the browser login.
- `this.diagnostics` logs on stderr with `--verbose` or `DEBUG`, secrets masked. The base command logs the parsed input, a follow logs each state change, and a plugin passes `createRequestHooks(this.diagnostics)` to its ky client to log each request and retry. A plugin logs each step its command takes and the values it derives, with the values as fields, never in the message.
- `this.failWith(result)` returns a result and exits 1, for a result that is a failure.
- `mapError` turns a service's errors into `CommandError`s. Fill `retryable`, `retryAfterMs` and `details.service` there. A follow shows a retried error through it too.

## Use it in a plugin

A plugin lists the package in `dependencies`, so its build keeps it external and npm installs it beside the plugin. The package's own dependencies, such as `@oclif/core` and `valibot`, come with it. The plugin declares only what it imports itself.

In this repo:

```json
{ "dependencies": { "@adobe/aio-cli-lib-commerce": "workspace:^" } }
```

pnpm publishes `workspace:^` as a caret range on the version in this repo. In another repo, use a range from npm, such as `"^1.0.0"`.

In this repo the package resolves to its TypeScript source in `source/`. The published package has the build in `dist/`, one module per entry point. `publishConfig.exports` points the exports there when it is packed.

A command extends `CommerceCommand` with its own class as the type argument:

```ts
import { CommerceCommand } from "@adobe/aio-cli-lib-commerce";

export default class Hello extends CommerceCommand<typeof Hello> {
  static override enableJsonFlag = true;

  override async run() {
    this.output.rows([["Greeting", "hello"]]);

    return await Promise.resolve({ greeting: "hello" });
  }
}
```

A plugin's own base class between `CommerceCommand` and its commands declares `static override baseFlags = CommerceCommand.baseFlags;`. oclif builds a command's manifest entry from its parent classes only up to the first one that has no static properties of its own. Without that line, a class with statics below the plugin's base class, such as one that sets `enableJsonFlag`, cuts off `--verbose` from the help of every command that extends it.

## Colors

Core colors its output with five tokens. Each defaults to a named ANSI color, so it follows the terminal's palette.

| Token | Default | Used for |
| --- | --- | --- |
| `command` | `cyan` | A command on its own line, the running step of a follow |
| `success` | `green` | Passed checks, finished steps |
| `warning` | `yellow` | Warnings, a follow that timed out |
| `error` | `red` | Failed checks and steps |
| `muted` | `dim` | Labels, table headers, pending steps |

Users change them under the `commerce` key of aio's theme file, `theme.json` in aio's config folder (`~/.config/@adobe/aio-cli/theme.json`, or under `XDG_CONFIG_HOME` when it is set). A value is any color oclif's theme accepts, such as a named color or a hex value:

```json
{ "commerce": { "command": "magenta", "muted": "#888888" } }
```

A table cell given a token shows in its color, and the columns stay aligned.

There is no color off a terminal, with `NO_COLOR`, or with `AIO_DISABLE_THEME`. `FORCE_COLOR` forces color. Help output stays plain.
