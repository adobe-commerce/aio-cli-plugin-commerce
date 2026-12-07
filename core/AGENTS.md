# AGENTS.md

Rules for code in `core/`, the package `@adobe/aio-cli-lib-commerce`. How commands behave is in [CONVENTIONS.md](CONVENTIONS.md). How code in this repo is written, linted and tested is in the [repo's AGENTS.md](../AGENTS.md). This file adds only what is specific to core.

## Entry points

Core's interface is three files:

- `source/index.ts`, imported as `@adobe/aio-cli-lib-commerce`: the base command, `CommandError`, the shared flags and the type of a followed operation.
- `source/output.ts`, imported as `@adobe/aio-cli-lib-commerce/output`: the types of the output a command prints through, for helpers outside the command class.
- `source/project.ts`, imported as `@adobe/aio-cli-lib-commerce/project`: primitives that read and edit an app project's files (`ProjectDraft`, YAML, package manager and installed packages, dot-env, detached processes, aio config by source).

`package.json` exports these three files and nothing else. Every other file lives in `source/lib/`, and files there import each other through `#lib/*`. Nothing outside core imports from `source/lib/`, and neither do core's own tests.

An entry file names every export it re-exports, such as `export { CommandError } from "#lib/errors";`. It never uses `export *`, and it never exports a name only because a `lib/` file exports it. Exports are flat names, never namespace objects.

## What goes on the interface

Core holds primitives any plugin can use. Domain logic stays in its plugin: core never knows a plugin's config keys, never selects an instance, and holds nothing of aio's app config (`app.config.yaml`, `appActions`).

Before you add an export, run the deletion test: imagine the export gone and look at what its callers would have to write instead. Add it only when that code would come back in more than one plugin (the instance plugin here, the app plugin in `adobe/aio-commerce-sdk`), or when a plugin must reproduce exactly what core already does, such as the error a command would print or the type of a base command member.

Prefer one export that does a whole step over several that callers must combine in the right order. `confirm` checks that a prompt can run, names the target, defaults to No and ends the command on a No; callers don't do those steps themselves.

`source/project.ts` holds more than the lint limit of 6 exports, so `vite.config.ts` pins its exact count. A change to that interface changes the count in the same commit. Removing or renaming any export breaks the plugins that use it and needs a changeset.

## Errors

`source/lib/errors.ts` holds `CommandError`, the exit codes and how an error and its causes become the error a command reports. Don't define an error class or exit code anywhere else in core. Errors are built with lib-core's `stringifyError` for the text of a thrown value. How a failure prints is in `source/lib/failure.ts`, and masking of what errors and diagnostics print stays in `source/lib/mask.ts`.

## Output and color

Everything core prints goes through `source/lib/output.ts`, `source/lib/failure.ts` and `source/lib/follow.ts`, colored by the tokens in `source/lib/style.ts` through oclif's `colorize`. Plugins never call `styleText` or another color library: they print through the command's `output`, and a command line in backticks gets its color from core.

## Tests

Tests import only the three entry points and their own fixtures under `#test/*`. Test the behavior of a `lib/` file through the export that uses it, for example duration parsing through `--timeout` on a fixture command. When an export absorbs another, replace the old tests with tests of the new export; don't keep both.

Core's test config sets `FORCE_COLOR`, because oclif reads it once when it loads. A test that needs no color removes it with `vi.stubEnv`.
