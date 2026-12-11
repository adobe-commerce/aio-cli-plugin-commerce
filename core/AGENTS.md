# AGENTS.md

Rules for code in core, the package `@adobe/aio-cli-lib-commerce`. How commands behave is in the repo's [CONVENTIONS.md](../CONVENTIONS.md). How code in this repo is written, linted and tested is in the [repo's AGENTS.md](../AGENTS.md). This file adds only what is specific to core.

## Entry points

- Plugins import only the entry points that `package.json` exports. Everything else is internal and may change without notice.
- Code is grouped in folders by area. An area that plugins use has its own entry point at the root of its folder. No file shares its folder's name.
- An entry point names every export it re-exports. It never uses `export *`, and it never exports a name only because an internal file exports it. Exports are flat names, never namespace objects.
- Removing or renaming an export breaks the plugins that use it and needs a changeset.

## What goes on the interface

Core holds primitives any plugin can use. Domain logic stays in its plugin: core never knows a plugin's config keys, never selects an instance, and holds nothing of aio's app config.

Before you add an export, run the deletion test: imagine the export gone and look at what its callers would have to write instead. Add it only when that code would come back in more than one plugin, or when a plugin must reproduce exactly what core already does, such as the error a command would print or the type of a base command member.

Prefer one export that does a whole step over several that callers must combine in the right order.

## Errors

Core has one error class and one table of exit codes. Don't define another error class or exit code anywhere in core. How a failure prints, and how secrets are masked in it and in diagnostics, each live in one place.

## Output and color

Everything core prints goes through its output, colored by core's tokens. Plugins never call `styleText` or another color library: they print through the command's output, and a command in backticks gets its color from core.

## Tests

Tests import only the entry points and their own fixtures. Test an internal file through the export that uses it. When an export absorbs another, replace the old tests with tests of the new export; don't keep both.

oclif reads `FORCE_COLOR` once when it loads, so core's test config sets it. A test that needs no color removes it with `vi.stubEnv`.
