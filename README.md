# @adobe/aio-cli-plugin-commerce

The `aio commerce` plugin for the Adobe I/O CLI. It owns the `aio commerce instance` commands. It also lists `@adobe/aio-cli-plugin-commerce-app` in `oclif.plugins` and as a dependency, so installing it installs the `aio commerce app` commands too.

## Install

```sh
aio plugins install @adobe/aio-cli-plugin-commerce
```

## Develop locally

The app plugin is not published yet, so you test the packed tarballs of both plugins instead of linking them. The `aio-commerce-sdk` checkout must sit next to this one:

```text
<workspace>/
  aio-cli-plugin-commerce/
  aio-commerce-sdk/cli/aio-cli-plugin-commerce-app/
```

Run `pnpm run local:install`. It does this:

1. Builds and packs the app plugin into `aio-commerce-sdk/.local-testing/`.
2. Builds and packs this plugin into `.local-testing/`.
3. Runs `aio plugins install file:<tarball>` for the app plugin and then for this plugin. Install the app plugin first. npm finds it already installed and does not look for it on the registry, where it does not exist.

Run it again after every change. `aio plugins` lists both plugins without `(link)`. `./bin/dev.js commerce ...` runs the plugin from source without installing it.

For `pnpm install`, `pnpm-workspace.yaml` overrides the app plugin with a `link:` path to its source folder, so the type checks see it. `aio` never reads that override. Remove the override and the app plugin install step once the app plugin is published.

## Add a command

Add a file under `src/commands/`. The path becomes the command, so `src/commands/commerce/where.ts` is `aio commerce where`. `pnpm build` writes one file per command to `dist/commands/`.

## Scripts

- `pnpm check` runs formatting, lint, type checks and tests.
- `pnpm format` and `pnpm lint` run them one at a time.
- `pnpm build` bundles the commands with `vp pack`.
- `pnpm run pack` packs the plugin into `.local-testing/`. It writes `oclif.manifest.json` before packing and removes it afterwards.
