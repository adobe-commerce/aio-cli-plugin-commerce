---
"@adobe/aio-cli-plugin-commerce": major
---

Rewrite the plugin in TypeScript. It has no commands of its own now. It depends on `@adobe/aio-cli-plugin-commerce-instance`, `@adobe/aio-cli-plugin-commerce-extensibility` and `@adobe/aio-cli-plugin-commerce-app` and lists them as oclif plugins, so installing it installs the `aio commerce instance`, `aio commerce extensibility` and `aio commerce app` commands.

`aio commerce init`, `aio commerce dev` and `aio commerce test` are removed. `aio commerce extensibility app-setup` and `aio commerce extensibility tools-setup` keep their names. The `commerce` topic reads "Manage Commerce instances and the apps that extend them".
