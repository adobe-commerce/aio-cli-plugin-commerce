# How the instance plugin applies the conventions

Every `aio commerce` plugin follows the [CLI conventions](../../../core/CONVENTIONS.md). This file holds only the rules of `@adobe/aio-cli-plugin-commerce-instance`, the `aio commerce instance` commands.

## Selection

- This plugin owns the instance selection. The order it resolves an instance in, and the `commerce:instance:resolve` hook that other plugins run, are in section 6 of the conventions.
- The global selection is `commerce.instance` in aio's global config. Only `use` writes it, and `delete` clears it when it deletes that instance. An app project's binding is the same entry in the project's `.aio`, which the `commerce:instance:bind` hook writes and clears for the commands of other plugins such as `aio commerce app associate`, and which `delete` clears when it deletes that instance. The entry and how it is read are defined in `source/lib/instance/context/store.ts`.
- The base URL decides the instance's type and tenant id, as `source/lib/instance/context/url.ts` reads it. A SaaS instance's region and environment come from its Commerce Cloud Manager record when `use` or the bind hook saves it. No flag sets these fields. An entry saved before a field existed is invalid until the instance is selected again.
- An alias names an instance's base URL on this computer, for the organization aio was logged in to when it was saved. Aliases live in aio's global config under their organization's id, never in a project's `.aio`, and are defined in `source/lib/instance/context/aliases.ts`. A command turns an alias into its base URL before it reads anything else. A selector that is neither a URL nor an alias saved on this computer is a tenant id, which the command looks up in the organization's Commerce Cloud Manager listing, so an alias wins over a tenant id of the same name.
- An instance's base, Admin, GraphQL and API URLs are the ones Commerce Cloud Manager sends once the instance is ready, and are built from its cell code before that, as `source/lib/instance/context/url.ts` builds them. A pending instance can be named, selected and aliased. An instance with neither has no URLs, and no command can name it.

## Lifecycle

- Creating and deleting Commerce instances in CI is not supported.
- `create` and `delete` follow the operation in Commerce Cloud Manager with `--follow`. Commerce Cloud Manager has no operation id to adopt, so a conflict is an error.

## Names and flags

These add to section 9 of the conventions.

| Noun | Use | Never |
| --- | --- | --- |
| environment | `sandbox` or `production`, the kind of instance `create` makes. | type |
| product | `accs` (Adobe Commerce as a Cloud Service) or `aco` (Adobe Commerce Optimizer). `source/lib/ccm/words.ts` maps them to Commerce Cloud Manager's names. | saas, optimizer |

Flags, filters and prompts take regions, environments, cloud providers, data packs, products and states as short lowercase words, such as `--region na`, and `source/lib/ccm/words.ts` matches each word to Commerce Cloud Manager's value. Human output and `--json` show the values as Commerce Cloud Manager sends them, and `--json` names an instance's environment `environment`, not `type`.

Verbs: `alias` names an instance on this computer, or lists the names without connecting, `open` opens the instance's Admin in the browser, and `where` shows the selection without connecting. `create options` shows what `create` accepts.

Flags: `-e, --environment` (alias `--env`) and `--cloud-provider` (`aws` or `azure`) on `create`, `--alias` on `use` and `--remove` on `alias`. `-e` is the only short option this plugin adds.
