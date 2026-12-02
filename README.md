# @adobe/aio-cli-plugin-commerce

Extend the Adobe I/O CLI with Adobe Commerce use cases under the `aio commerce` namespace, reusing aio authentication and configuration.

## Install and authenticate

```sh
aio plugins install @adobe/aio-cli-plugin-commerce
aio login
aio console org select
aio commerce instance list
```

## Commands

| Command family | Reference |
| --- | --- |
| `aio commerce instance` | [Instance management](docs/commands/instance.md): select, inspect, create and delete Commerce instances, and call their REST and GraphQL APIs. |
| `aio commerce storefront` | [Storefront](docs/commands/storefront.md): scaffold and run an Adobe Commerce storefront on Edge Delivery Services. |
| `aio commerce extensibility` | [Extensibility](docs/commands/extensibility.md): set up a Commerce Extensibility app and the tools a coding agent uses in it. |

## Develop locally

```sh
pnpm install
pnpm check
pnpm build
pnpm run pack
./bin/dev.js commerce --help
```

`pnpm run pack` writes the tarball to `.local-testing/`, generates its oclif manifest, and removes the checkout's generated manifest afterwards. `pnpm run local:install` builds, packs, and installs the tarball into your aio installation.

Tests isolate home/configuration and use synthetic credentials with intercepted HTTP requests. They do not verify live SaaS/PaaS permissions or provision resources. Use an authorized environment for any separate live compatibility checks.
