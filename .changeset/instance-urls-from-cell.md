---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

An instance's base, Admin, GraphQL and REST URLs are built from its Commerce Cloud Manager record, so an instance has them from its creation. `list` and `info` show the base URL of a pending instance, and `use`, `alias`, `info` and the other instance commands take it. `doctor` skips its checks of an instance that is not ready yet.
