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
| `aio commerce instance` | [Instance management](docs/commands/instance.md): select, inspect, create and delete Commerce instances. |
| `aio commerce app` | [App Management apps](https://github.com/adobe/aio-commerce-sdk/blob/aio-commerce-cli/cli/aio-cli-plugin-commerce-app/README.md): create, check, associate and install App Management apps from their app project. |
| `aio commerce extensibility` | [Extensibility](docs/commands/extensibility.md): set up a Commerce Extensibility app and the tools a coding agent uses in it. |

To build or change the plugin, see the [repository README](https://github.com/adobe-commerce/aio-cli-plugin-commerce#readme).
