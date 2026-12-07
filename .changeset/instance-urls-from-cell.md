---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

An instance's base, Admin, GraphQL and API URLs are the ones Commerce Cloud Manager sends once the instance is ready, and are built from its cell code before that, so an instance has them from its creation. The Admin URL of an Adobe Commerce Optimizer or catalog instance is its Optimizer Studio, and its API URL is its catalog. `open` opens that Optimizer Studio. An old instance with neither has no URLs. `list` and `info` show the base URL of a pending instance, and `use`, `alias`, `info` and the other instance commands take it, whatever cell Commerce Cloud Manager names its host after. `doctor` fails with `instance-not-ready` on an instance that is not ready yet, with the command that follows it, as `open` does.
