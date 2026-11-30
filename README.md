# @adobe/aio-cli-plugin-commerce

The `aio commerce` plugin for the Adobe I/O CLI. It has no commands of its own. It lists these plugins in `oclif.plugins` and as dependencies, so installing it installs them all:

- `@adobe/aio-cli-plugin-commerce-instance`
- `@adobe/aio-cli-plugin-commerce-app`

## Install

```sh
aio plugins install @adobe/aio-cli-plugin-commerce
```

## Develop locally

The sub-plugins are not published yet. `pnpm-workspace.yaml` overrides them with `link:` paths to the `aio-commerce-sdk` checkout next to this one:

```text
<workspace>/
  aio-cli-plugin-commerce/
  aio-commerce-sdk/cli/aio-cli-plugin-commerce-{instance,app}/
```

1. Build each sub-plugin in `aio-commerce-sdk`: `pnpm build` in its folder.
2. Run `pnpm install` and `pnpm build` here.
3. Run `aio plugins link .` here, then `aio commerce --help`.
4. When you finish, run `aio plugins unlink @adobe/aio-cli-plugin-commerce`.

`./bin/dev.js commerce ...` runs the plugin without linking it.

Remove the `overrides` block from `pnpm-workspace.yaml` once the sub-plugins are published.

## Add a command

Add a file under `src/commands/`. The path becomes the command, so `src/commands/commerce/where.ts` is `aio commerce where`. `pnpm build` writes one file per command to `dist/commands/`. Until the first command exists, `pnpm build` does nothing.

## Scripts

- `pnpm check` runs formatting, lint, type checks and tests.
- `pnpm format` and `pnpm lint` run them one at a time.
- `pnpm build` bundles the commands with `vp pack`.
- `pnpm pack` writes `oclif.manifest.json` before packing and removes it afterwards.
