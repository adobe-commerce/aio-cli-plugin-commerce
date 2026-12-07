---
"@adobe/aio-cli-plugin-commerce": minor
"@adobe/aio-cli-plugin-commerce-instance": major
"@adobe/aio-cli-plugin-commerce-extensibility": major
---

Publish the `aio commerce instance` and `aio commerce extensibility` commands as their own plugins, `@adobe/aio-cli-plugin-commerce-instance` and `@adobe/aio-cli-plugin-commerce-extensibility`, and the code they share as `@adobe/aio-cli-lib-commerce`. `@adobe/aio-cli-plugin-commerce` no longer bundles them. It depends on them and on `@adobe/aio-cli-plugin-commerce-app`, which adds the `aio commerce app` commands, so installing it installs all three plugins.
