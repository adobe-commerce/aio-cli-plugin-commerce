# aio-cli-plugin-commerce

This repository builds `@adobe/aio-cli-plugin-commerce`, which extends the Adobe I/O CLI with Adobe Commerce use cases under `aio commerce`. How to install and use it is in the [package README](packages/aio-cli-plugin-commerce/README.md).

## Layout

The repository is a pnpm workspace. Its root is private and holds only the tooling: format, lint, type check, tests, knip and changesets.

| Folder | What it holds |
| --- | --- |
| `packages/aio-cli-plugin-commerce` | The published package: its bin, its oclif configuration, and the plugins its tarball bundles. |
| `packages/aio-cli-plugin-commerce-instance` | The `aio commerce instance` commands, a bundled plugin. |
| `packages/common` | What every plugin shares, and the [CLI conventions](packages/common/CONVENTIONS.md). |
| `packages/legacy/` | The `aio commerce extensibility` commands from 0.9, kept as they were. |
| `scripts`, `tooling`, `configs` | The pack scripts, the lint plugins and the shared TypeScript configuration. |

## Develop locally

```sh
pnpm install
pnpm check
pnpm build
pnpm run pack
./packages/aio-cli-plugin-commerce/bin/dev.js commerce --help
```

`pnpm run pack` writes the tarball to `packages/aio-cli-plugin-commerce/.local-testing/`, generates its oclif manifest, and removes the checkout's generated manifest afterwards. `pnpm run local:install` builds, packs, and installs the tarball into your aio installation.

Tests isolate home/configuration and use synthetic credentials with intercepted HTTP requests. They do not verify live SaaS/PaaS permissions or provision resources. Use an authorized environment for any separate live compatibility checks.
