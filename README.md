# aio-cli-plugin-commerce

This repository builds `@adobe/aio-cli-plugin-commerce`, which extends the Adobe I/O CLI with Adobe Commerce use cases under `aio commerce`, and the packages it installs. How to install and use it is in the [package README](plugins/aio-cli-plugin-commerce/README.md).

## Layout

The repository is a pnpm workspace. Its root is private and holds only the tooling: format, lint, type check, tests, knip and changesets.

| Folder | What it holds |
| --- | --- |
| `plugins/aio-cli-plugin-commerce` | `@adobe/aio-cli-plugin-commerce`, the package users install. It has no commands of its own and depends on the plugins that have them, including `@adobe/aio-cli-plugin-commerce-app` from [aio-commerce-sdk](https://github.com/adobe/aio-commerce-sdk). |
| `plugins/aio-cli-plugin-commerce-instance` | `@adobe/aio-cli-plugin-commerce-instance`, the `aio commerce instance` commands. |
| `plugins/legacy/aio-cli-plugin-commerce-extensibility` | `@adobe/aio-cli-plugin-commerce-extensibility`, the `aio commerce extensibility` commands from 0.9, kept as they were. |
| `core` | `@adobe/aio-cli-lib-commerce`, what every plugin shares, and the [CLI conventions](core/CONVENTIONS.md). |
| `scripts`, `tooling`, `configs` | Private: the pack scripts, the lint plugins and the shared TypeScript configuration. |

## Develop locally

```sh
pnpm install
pnpm check
pnpm build
pnpm run pack
pnpm smoke
./plugins/aio-cli-plugin-commerce/bin/dev.js commerce --help
```

`pnpm run pack` writes the tarballs of the four published packages to `.local-testing/`. Each plugin's tarball gets its oclif manifest, and the checkout's copy is removed afterwards. `pnpm smoke` installs those tarballs together with npm into a temporary folder and runs a command of each family. `aio plugins install` can't install the facade's tarball before the other three packages are on a registry, because npm looks for them there.

Tests isolate home/configuration and use synthetic credentials with intercepted HTTP requests. They do not verify live SaaS/PaaS permissions or provision resources. Use an authorized environment for any separate live compatibility checks.
