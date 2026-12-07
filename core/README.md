# @adobe/aio-cli-lib-commerce

What every `aio commerce` plugin shares: the base command and the rest of the code behind the [CLI conventions](CONVENTIONS.md). The conventions say how commands behave; this file says how a plugin uses this package.

It holds only what every plugin uses. Code that only some plugins use, such as instance selection, stays in those plugins.

## Modules

Import each module by its path, such as `@adobe/aio-cli-lib-commerce/command`.

| Module | What it provides |
| --- | --- |
| `command` | `CommerceCommand`, the base command: typed `this.flags` and `this.args`, `--verbose`, the error output and exit codes, and the streams it prints to. |
| `errors` | `CommandError`, `EXIT_CODES`, and the `ErrorMapper` type for a service's errors. `instanceof CommandError` also matches an error from another plugin's copy of this package. |
| `error-text` | `stringifyError`, the text of anything thrown, with the list of issues of a lib-core validation error. |
| `brands` | The Commerce SDK's error brands, which identify an error's class across copies of its code. |
| `flags` | `followFlags` (`--follow`, `--timeout`), `dryRunFlag` and `yesFlag`. |
| `prompts` | `canPrompt`, `requireInput`, `requireConfirmation` and `answerOrExit`. |
| `auth` | `createTokenReader`, which reads the user's token from aio's login, and `readContextName`. |
| `preview` | The `--dry-run` document and how it prints. |
| `diagnostics` | The tslog logger behind `--verbose` and `DEBUG`. |
| `mask` | Masking of secrets in output. |
| `json` | A schema for JSON values, such as a response body. |
| `duration` | Parsing of durations such as `90s` or `20m`. |
| `output/log`, `output/style`, `output/streams` | Human output with clack, and the streams a command prints to. |

## Use it in a plugin

A plugin lists the package in `dependencies`, so its build keeps it external and npm installs it beside the plugin. The package's own dependencies, such as `@oclif/core` and `valibot`, come with it. The plugin declares only what it imports itself.

In this repo:

```json
{ "dependencies": { "@adobe/aio-cli-lib-commerce": "workspace:^" } }
```

pnpm publishes `workspace:^` as a caret range on the version in this repo. In another repo, use a range from npm, such as `"^1.0.0"`.

In this repo the package resolves to its TypeScript source in `source/`. The published package has the build in `dist/`: one ESM module and one type declaration per source file. `publishConfig.exports` points the exports there when it is packed.

A command extends `CommerceCommand` with its own class as the type argument:

```ts
import { CommerceCommand } from "@adobe/aio-cli-lib-commerce/command";

export default class Hello extends CommerceCommand<typeof Hello> {
  static override enableJsonFlag = true;

  override async run() {
    return await Promise.resolve({ greeting: "hello" });
  }
}
```

A plugin's own base class between `CommerceCommand` and its commands declares `static override baseFlags = CommerceCommand.baseFlags;`. oclif builds a command's manifest entry from its parent classes only up to the first one that has no static properties of its own. Without that line, a class with statics below the plugin's base class, such as one that sets `enableJsonFlag`, cuts off `--verbose` from the help of every command that extends it.
