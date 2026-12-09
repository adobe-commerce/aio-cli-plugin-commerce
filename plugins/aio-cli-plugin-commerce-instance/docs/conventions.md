# How the instance plugin applies the conventions

Every `aio commerce` plugin follows the [CLI conventions](../../../CONVENTIONS.md). This file holds only the rules of `@adobe/aio-cli-plugin-commerce-instance`, the `aio commerce instance` commands.

## Selection

- This plugin owns the instance selection. The order it resolves an instance in, and the `commerce:instance:resolve` and `commerce:instance:bind` hooks that other plugins run, are in section 6 of the conventions.
- The resolve hook's answer has `saved`, which says whether the instance is saved on this computer: the selection of the folder's `.aio`, the global selection, or an alias of the organization aio is logged in to. The selection the hook falls back to is saved by definition; an instance the selector names is saved when its base URL is one of these. A plugin that sends aio's login to an instance the user typed checks `saved` first, so a typo or a pasted URL never receives the token. Saving an instance, or an alias for it, is how a user trusts it.
- The global selection is `commerce.instance` in aio's global config. Only `use` writes it, and `delete` clears it when it deletes that instance. A folder's `.aio` selects an instance with the same entry in aio's local config. Only the bind hook writes it, for the commands of other plugins, and `delete` clears it when it deletes the instance it selects. The plugin's instance context code defines the entry and how it is read.
- The base URL decides the instance's type and tenant id. A SaaS instance's name, region and environment come from its Commerce Cloud Manager record when `use` or the bind hook saves it. No flag sets these fields. The name is for display: messages, prompts and receipts name an instance with it as core's `formatInstance` does, `where` and the context lines show it, and nothing selects or compares an instance by it. An entry saved without a name still works.
- An alias names an instance's base URL on this computer, for the organization aio was logged in to when it was saved. Aliases live in aio's global config under their organization's id, never in a folder's `.aio`. Only the current organization's aliases resolve and show, and an alias that exists only in another organization fails with an error that names it. A command turns an alias into its base URL before it reads anything else. A selector that is neither a URL nor an alias saved on this computer is a tenant id, which the command looks up in the organization's Commerce Cloud Manager listing, so an alias wins over a tenant id of the same name.
- An instance's URLs are the ones Commerce Cloud Manager sends once the instance is ready, and are built from its cell code before that. A pending instance can be named, selected and aliased. An instance with neither has no URLs, and no command can name it.

## Lifecycle

- Creating and deleting Commerce instances in CI is not supported.
- `create` and `delete` follow the operation in Commerce Cloud Manager with `--follow`. Commerce Cloud Manager has no operation id to adopt, so a conflict is an error.

## Names and flags

These add to section 9 of the conventions.

| Noun | Use | Never |
| --- | --- | --- |
| environment | `sandbox` or `production`, the kind of instance `create` makes. | type |
| product | `accs` (Adobe Commerce as a Cloud Service) or `aco` (Adobe Commerce Optimizer). | saas, optimizer |

Flags, filters and prompts take Commerce Cloud Manager's values, such as regions, products and states, as short lowercase words, such as `--region na`, matched without regard to case. Human output and `--json` show the values as Commerce Cloud Manager sends them, except that human output shows a product by its short name. In `--json`, every command shows an instance with the same fields, chosen by name: `id` is its Commerce Cloud Manager id, `tenantId` is the tenant id the commands take, and its environment is `environment`, not `type`.

Verbs: `alias` names an instance on this computer, or lists the names without connecting, `open` opens the instance's UI in the browser, and `where` shows the selection without connecting. `create options` shows what `create` accepts.

Flags: `-e, --environment` (alias `--env`) is the only short option this plugin adds. The plugin's own flags are in each command's `--help`.
