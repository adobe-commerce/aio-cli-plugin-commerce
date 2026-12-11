---
"@adobe/aio-cli-plugin-commerce-instance": major
---

Add the `aio commerce instance` commands, which select, inspect, create and delete Commerce instances through Commerce Cloud Manager.

- `list` lists the organization's instances by name, with their state, product, base URL and aliases. `--product` and `--state` filter them. On a terminal, the instance that commands use in the current folder shows in green, and each state in the color of its role: ready as success, a state still changing as progress, not ready as a warning, error as an error, and deprovisioned or unknown states muted.
- `info [<instance>]` shows every fact about one instance: its state, product, environment, region, base, Admin, GraphQL and API URLs, its aliases and whether it is selected. A ready Adobe Commerce as a Cloud Service instance also has the Experience URL, the Admin in Experience Cloud.
- `use [<instance>]`, also `select`, selects the instance that commands use when you don't name one, and `--alias <name>` also saves an alias for it.
- `alias <instance> <name>` names an instance on this computer without selecting it, `alias <name> --remove` removes the name, and `alias` alone lists the aliases without connecting.
- `where` shows the selected instance without connecting.
- `open [<instance>]` opens the Commerce Admin in Experience Cloud, or the Optimizer Studio of an Adobe Commerce Optimizer instance, and prints its URL.
- `doctor [<instance>]` runs read-only checks of the instance's GraphQL, API and Admin, and exits 1 when one fails. A PaaS URL it is given must be saved, as the selection or with an alias, or it fails with `instance-not-saved` before it sends your aio login anywhere.
- `create` creates a SaaS instance and asks on a terminal for the inputs you leave out, then prints the command that makes the same instance without prompts. `create options` shows the regions, products, environments, cloud providers and data packs `create` accepts, and the credits left.
- `delete [<instance>]` deletes a SaaS instance after you type its name, and clears the selection when it deletes the selected instance. Without a terminal it needs `<instance>`, even with `--yes`.

A command takes the instance as its base URL, its tenant id, which it looks up in Commerce Cloud Manager, or an alias. An Admin or Experience Cloud URL fails with `invalid-saas-host` and names the instance's base URL. Without `<instance>`, a command uses the instance this project selects, else the saved default that `use` selects, and names it on stderr. With neither, it asks on a terminal and fails with `missing-input` elsewhere. `info`, `open` and `delete` refuse a PaaS instance with `paas-unsupported`.

Aliases live in aio's global config on this computer, saved for the organization aio is logged in to. Only that organization's aliases resolve and show, and an alias of another organization fails with `alias-org-mismatch`.

Flags, filters and prompts take products (`accs`, `aco`), environments, regions, cloud providers, data packs and states as short words in any case, such as `--region na`. Output shows these values as Commerce Cloud Manager sends them, except that human output shows the products as ACCS and ACO.

Every command except `open` has `--json`. `info`, `create` and `delete` take `--follow` to wait until the instance is ready or gone, with `--timeout`. `use`, `alias`, `create` and `delete` take `--dry-run`. `--verbose` shows each step, where the organization, login and instance came from, and every Commerce Cloud Manager request.

Other plugins resolve the instance a command acts on, the same way, with the `commerce:instance:resolve` hook, and bind an instance to a folder's `.aio`, or clear that binding, with the `commerce:instance:bind` hook. The resolve hook also says whether the instance is saved on this computer, as the selection or an alias, so a plugin can refuse to send aio's login to a URL the user only typed, and gives a SaaS instance's aliases and name for messages, looking the name up in Commerce Cloud Manager when nothing saved has it.
