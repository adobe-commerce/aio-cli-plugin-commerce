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

| Command family | What it is for |
| --- | --- |
| `aio commerce instance` | Select, inspect, create and delete Commerce instances. |
| `aio commerce app` | Create, check, associate and install App Management apps from their app project. See its [README](https://github.com/adobe/aio-commerce-sdk/blob/aio-commerce-cli/cli/aio-cli-plugin-commerce-app/README.md). |
| `aio commerce api` | Send REST and GraphQL requests to a Commerce instance's APIs. See its [README](https://github.com/adobe/aio-commerce-sdk/blob/aio-commerce-cli/cli/aio-cli-plugin-commerce-api/README.md). |
| `aio commerce extensibility` | Set up a Commerce Extensibility app and the tools a coding agent uses in it. |

Each command's `--help` lists its arguments, flags and examples.

To build or change the plugin, see the [repository README](https://github.com/adobe-commerce/aio-cli-plugin-commerce#readme).
