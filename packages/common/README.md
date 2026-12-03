# @aio-cli-plugin-commerce/common

What every `aio commerce` plugin shares: the base command and the rest of the code behind the [CLI conventions](CONVENTIONS.md). The conventions say how commands behave; this file says how a plugin uses this package.

It holds only what every plugin uses. Code that only some plugins use, such as instance selection, stays in those plugins.

## Modules

Import each module by its path, such as `@aio-cli-plugin-commerce/common/command`.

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

The package is TypeScript source only. A plugin lists it in `devDependencies`, and its build inlines it into the plugin's own files.

In this repo:

```json
{ "devDependencies": { "@aio-cli-plugin-commerce/common": "workspace:*" } }
```

In another repo, as a pnpm git dependency on a branch:

```json
{
  "devDependencies": {
    "@aio-cli-plugin-commerce/common": "github:adobe-commerce/aio-cli-plugin-commerce#aio-commerce-cli&path:/packages/common"
  }
}
```

The lockfile pins the commit. Updating the lockfile moves it to the branch's latest commit.

Its other dependencies are peers. A plugin declares only what its own code imports, such as `@oclif/core` for its commands. pnpm installs the other peers for it, and the build inlines them with the package. The peer ranges here match the workspace catalog, so a plugin in this repo gets the same versions.

A command extends `CommerceCommand` with its own class as the type argument:

```ts
import { CommerceCommand } from "@aio-cli-plugin-commerce/common/command";

export default class Hello extends CommerceCommand<typeof Hello> {
  static override enableJsonFlag = true;

  override async run() {
    return await Promise.resolve({ greeting: "hello" });
  }
}
```

A plugin's own base class between `CommerceCommand` and its commands declares `static override baseFlags = CommerceCommand.baseFlags;`. oclif builds a command's manifest entry from its parent classes only up to the first one that has no static properties of its own. Without that line, a class with statics below the plugin's base class, such as one that sets `enableJsonFlag`, cuts off `--verbose` from the help of every command that extends it.
