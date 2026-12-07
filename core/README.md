# @adobe/aio-cli-lib-commerce

What every `aio commerce` plugin shares: the base command and the rest of the code behind the [CLI conventions](CONVENTIONS.md). The conventions say how commands behave; this file says how a plugin uses this package.

It holds primitives any plugin can use. Domain logic, such as instance selection or an app's setup, stays in its plugin.

## Entry points

| Import | What it provides |
| --- | --- |
| `@adobe/aio-cli-lib-commerce` | `CommerceCommand`, the base command. `CommandError`, the error a command reports. `commerceFlags`, the shared flags (`follow`, `followByDefault`, `dryRun`, `yes`). The `FollowOperation` type. `BACKGROUND_RETRY`, the retries of a read in a background process that follows an operation. |
| `@adobe/aio-cli-lib-commerce/output` | The `Output`, `Check` and `Row` types, for helpers outside the command class that take the command's output. `formatList`, a list inside a message or a check's message: indented lines, no glyphs, optionally cut to "and N more". |
| `@adobe/aio-cli-lib-commerce/project` | `ProjectDraft` (staged edits of a project's files, written on `commit()`), `ensureYamlNode`, `detectPackageManager`, `findInstalledPackage`, `findMissingPackages`, `readDotEnv`, `writeDotEnv`, `spawnDetached`, `waitForOwnerExit`, `readAioConfig` and `writeAioConfig`. |

A command gets the rest from the base class:

- `this.output` prints. `print`, `table`, `rows`, `checks` and `receipt` write results to stdout. `log.*` and `context` write messages to stderr, `spinner` shows the phase of slow work on a terminal, and `requireInputs` and `ask` prompt for missing input.
- `this.confirm(step)` confirms a destructive step, `this.preview(preview)` prints and returns a `--dry-run`, and `this.follow(operation)` follows an asynchronous operation. Its `read` passes the options it receives to its ky request, so ky retries a failing request and the progress shows each retry.
- `this.readToken()` reads the user's token from aio's login. `readToken({ login: false })` fails with `not-logged-in` instead of starting the browser login.
- `this.failWith(result)` returns a result and exits 1, for a result that is a failure.
- `mapError` turns a service's errors into `CommandError`s. Fill `retryable`, `retryAfterMs` and `details.service` there.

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

There is no color off a terminal, with `NO_COLOR`, or with `AIO_DISABLE_THEME`. `FORCE_COLOR` forces color. Help output stays plain.
