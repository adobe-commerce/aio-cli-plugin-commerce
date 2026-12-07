# How the instance plugin applies the conventions

Every `aio commerce` plugin follows the [CLI conventions](../../../core/CONVENTIONS.md). This file holds only the rules of `@adobe/aio-cli-plugin-commerce-instance`, the `aio commerce instance` commands.

## Selection

- This plugin owns the instance selection. The order it resolves an instance in, and the `commerce:instance:resolve` hook that other plugins run, are in section 6 of the conventions.
- The global selection is `commerce.instance` in aio's global config. Only `use` writes it, and `delete` clears it when it deletes that instance. An app project's binding is the same entry in the project's `.aio`, which only the `commerce:instance:bind` hook writes and clears, for the commands of other plugins such as `aio commerce app associate`. The entry and how it is read are defined in `source/lib/instance/context/store.ts`.
- The base URL decides everything else in the entry, as `source/lib/instance/context/url.ts` reads it, so no flag sets the other fields. An entry saved before a field existed is invalid until the instance is selected again.
- An alias names an instance's base URL on this computer. Aliases live in aio's global config, never in a project's `.aio`, and are defined in `source/lib/instance/context/aliases.ts`. A command turns an alias into its base URL before it reads anything else.
- An instance's base, Admin, GraphQL and REST URLs are built from its Commerce Cloud Manager record, as `source/lib/instance/context/url.ts` builds them. An instance has them from its creation, so a pending instance can be named, selected and aliased.

## Lifecycle

- Creating and deleting Commerce instances in CI is not supported.
- `create` and `delete` follow the operation in Commerce Cloud Manager with `--follow`. Commerce Cloud Manager has no operation id to adopt, so a conflict is an error.

## Names and flags

These add to section 9 of the conventions.

| Noun | Use | Never |
| --- | --- | --- |
| environment | `sandbox` or `production`, the kind of instance `create` makes. | type |
| product | `accs` (Adobe Commerce as a Cloud Service) or `aco` (Adobe Commerce Optimizer). `source/lib/commerce-cloud-manager/words.ts` maps them to Commerce Cloud Manager's names. | saas, optimizer |

The `environment` field of a saved SaaS instance is the service environment of its host, not this noun.

Verbs: `alias` names an instance on this computer, `open` opens the instance's Admin in the browser, and `where` shows the selection without connecting. `create options` shows what `create` accepts.

Flags: `-e, --environment` (alias `--env`) and `--cloud-provider` (`aws` or `azure`) on `create`, `--alias` on `use` and `--remove` on `alias`. `-e` is the only short option this plugin adds.
