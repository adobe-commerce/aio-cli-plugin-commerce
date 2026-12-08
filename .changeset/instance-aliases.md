---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

Add `aio commerce instance alias <instance> <name>`, which names an instance on this computer without selecting it, and `alias <name> --remove`, which removes the name. `use <instance> --alias <name>` saves an alias with the selection. Aliases live in aio's global config, never in a project's `.aio`, and every command that takes an instance takes an alias. An alias belongs to the organization aio is logged in to when it is saved. Only that organization's aliases resolve and show in `info` and `list`, the same name can name a different instance in each organization, and an alias of another organization fails with `alias-org-mismatch`, with that organization in `details.orgId`. `list` shows the aliases of each instance, and its `--json` adds `aliases` to each one.
