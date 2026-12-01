# @adobe/aio-cli-plugin-commerce

Extend the Adobe I/O CLI with Adobe Commerce use cases under the `aio commerce` namespace, reusing aio authentication and configuration.

This build does not bundle app commands.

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

## Develop locally

No sibling app-plugin checkout is required.

```sh
pnpm install
pnpm check
pnpm build
pnpm run pack
./bin/dev.js commerce --help
```

`pnpm run pack` writes the tarball to `.local-testing/`, generates its oclif manifest, and removes the checkout's generated manifest afterwards. `pnpm run local:install` builds, packs, and installs **this plugin only** into your aio installation. Do not use it when an isolated package smoke test is wanted.

Tests isolate home/configuration and use synthetic credentials with intercepted HTTP requests. They do not verify live SaaS/PaaS permissions or provision resources. Use an authorized environment for any separate live compatibility checks.
