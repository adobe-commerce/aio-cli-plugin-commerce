---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

Add `aio commerce instance alias <instance> <name>`, which names an instance on this computer without selecting it, and `alias <name> --remove`, which removes the name. `use <instance> --alias <name>` saves an alias with the selection. Aliases live in aio's global config, never in a project's `.aio`, and every command that takes an instance takes an alias. `list` shows the aliases of each instance, and its `--json` adds `aliases` to each one.
