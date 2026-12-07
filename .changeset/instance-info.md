---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

`aio commerce instance get` becomes `aio commerce instance info [<instance>]`, which shows every fact about one instance: its name, id, state, product, environment, region, base, Admin, GraphQL and REST URLs, its aliases, and whether it is selected and where that selection comes from. The environment and region are the ones Commerce Cloud Manager records for the instance. Its `--json` document is those facts. `--follow` and the refusal of a PaaS instance work as they did on `get`.
