---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

`create --type sandbox|production` becomes `-e, --environment sandbox|production`, with the alias `--env`. The rows `create` shows before it submits name it Environment. In `--json`, `list`, `create` and `delete` give an instance's environment as `environment`, not `type`.
