# aio-cli-plugin-commerce

This repository builds `@adobe/aio-cli-plugin-commerce`, which extends the Adobe I/O CLI with Adobe Commerce use cases under `aio commerce`, and the packages it installs. How to install and use it is in the [package README](plugins/aio-cli-plugin-commerce/README.md).

## Layout

The repository is a pnpm workspace. Its root is private and holds only the tooling: format, lint, type check, tests, knip and changesets.

| Folder | What it holds |
| --- | --- |
| `plugins/aio-cli-plugin-commerce` | `@adobe/aio-cli-plugin-commerce`, the package users install. It has no commands of its own and depends on the plugins that have them, including `@adobe/aio-cli-plugin-commerce-app` and `@adobe/aio-cli-plugin-commerce-api` from [aio-commerce-sdk](https://github.com/adobe/aio-commerce-sdk). |
| `plugins/aio-cli-plugin-commerce-instance` | `@adobe/aio-cli-plugin-commerce-instance`, the `aio commerce instance` commands. |
| `plugins/legacy/aio-cli-plugin-commerce-extensibility` | `@adobe/aio-cli-plugin-commerce-extensibility`, the `aio commerce extensibility` commands from 0.9, kept as they were. |
| `core` | `@adobe/aio-cli-lib-commerce`, what every plugin shares. The [CLI conventions](CONVENTIONS.md) say how every command behaves. |
| `scripts`, `tooling`, `configs` | Private: the pack scripts, the lint plugins and the shared TypeScript configuration. |

## Develop locally

```sh
pnpm install
pnpm check
pnpm build
pnpm run pack
./plugins/aio-cli-plugin-commerce/bin/dev.js commerce --help
```

`pnpm run pack` writes the tarballs of the published packages to `.local-testing/`. Each plugin's tarball gets its oclif manifest, and the checkout's copy is removed afterwards. `aio plugins install` can't install the facade's tarball before the packages it depends on are on a registry, because npm looks for them there.

Tests run with a temporary home and aio config, synthetic credentials and intercepted HTTP requests. They don't check live permissions or create resources.
