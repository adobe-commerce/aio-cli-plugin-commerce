# @adobe/aio-cli-plugin-commerce

Manage Adobe Commerce instances through the Adobe I/O CLI. This standalone plugin provides `aio commerce instance` commands; it does not install app commands.

## Install and authenticate

```sh
aio plugins install @adobe/aio-cli-plugin-commerce
aio login
aio console org select
aio commerce instance list
```

Connected commands reuse the current aio IMS user login and the globally selected Console organization. They do not open a login browser or store separate Commerce credentials. An expired or nearly expired login requires `aio login` again. CCM discovery and lifecycle operations require organization access; metadata and creation require manager permissions. Deletion also requires the backend deletion capability. CLI stage/prod selection determines the public CCM environment.

## Instance context

```sh
aio commerce instance use --instance https://api.commerce.adobe.com/tenant
aio commerce instance where --json
aio commerce instance get --json
```

`use` writes only this entry to the aio **global** configuration:

```json
{
  "commerce": {
    "instance": {
      "orgId": "selected-org@AdobeOrg",
      "baseUrl": "https://api.commerce.adobe.com/tenant"
    }
  }
}
```

The IMS organization comes from global `console.org.code`, not the numeric Developer Console `console.org.id`; it is not another Commerce selection. Changing organizations makes the old instance default unusable until you select an instance for the new organization. Local `.aio` values and environment overrides do not replace these two global selections.

For commands targeting an existing instance, resolution is:

1. Explicit `--instance <base-url>`.
2. The saved global instance for the current organization.
3. An interactive CCM selector, only when stdin is a TTY.

An invalid, inaccessible, deleted, or organization-mismatched default fails rather than silently selecting something else. An explicit URL overrides that default without changing it. `use` without a URL always opens the selector, even if a default exists. In automation, pass a URL explicitly or save a default first.

Only base URLs are accepted: no tenant IDs, names, REST resource URLs, or GraphQL endpoint URLs. Use the root reported by `list`, preserving its tenant/path prefix. HTTPS is required except for HTTP loopback development. Credentials, query strings, and fragments are prohibited in base URLs; trailing slashes are normalized.

`where` is entirely local: it does not authenticate, prompt, connect, or write. It reports the stored organization, selected organization, relationship status, and locally derived endpoints. These endpoints are not remotely verified.

## Commands

Every command accepts `--json`. Existing-instance commands accept `--instance` except `where`. `list` can filter by URL but does not resolve a default or prompt. `metadata` and `create` do not select an existing instance.

| Command | Purpose and additional flags |
| --- | --- |
| `instance list` / `instance ls` | Current-org CCM instances; `--product`, `--state`, `--instance`. Pending resources remain visible even without URLs. |
| `instance get` | Details for the authorized CCM instance matching the selected URL. |
| `instance metadata` | Available creation regions, products, environment types, and data packs. |
| `instance use` | Save an explicit URL or interactively select an accessible CCM instance; `--dry-run`. |
| `instance where` | Inspect the stored selection and its organization relationship without connecting. |
| `instance open` | Open supported Commerce Admin in Experience Cloud; `--json` returns its destination without opening a browser. |
| `instance create` | Create one standalone SaaS instance; options below. |
| `instance delete` | Delete one authorized standalone CCM instance; `--yes` / `-y`, `--wait`, `--timeout`, `--dry-run`. |
| `instance http METHOD [PATH]` | Send a REST request; `--data`, `--store`, `--graphql`, `--dry-run`. |
| `instance graphql QUERY` | Send a GraphQL query or mutation; `--dry-run`. |
| `instance doctor` | Read-only diagnostics; `--checks graphql,rest,admin,assets`. |

Prefix commands above with `aio commerce`. Use `--help` for complete flag usage.

### Creation and deletion

```sh
aio commerce instance metadata --json
aio commerce instance create --name example --type sandbox --region <region-code> --dry-run --json
aio commerce instance create --name example --type sandbox --region <region-code> --wait --timeout 20m --json
aio commerce instance create --name optimizer --product COMMERCE_OPTIMIZER --type sandbox --region <region-code> --json
aio commerce instance delete --instance https://api.commerce.adobe.com/tenant --yes --wait --json
```

Creation supports `--name`, `--product`, `--type sandbox|production`, `--region`, `--data-pack`, `--description`, `--wait`, `--timeout`, and `--dry-run`. The default product is `COMMERCE_AS_A_CLOUD_SERVICE`; `COMMERCE_OPTIMIZER` is also supported. Product/type/region/data-pack compatibility is validated against current metadata. Missing name, type, or region can be prompted in a TTY; all must be supplied in noninteractive sessions.

Deletion confirms the organization, canonical tenant ID, and name. Automation must pass `--yes`; it bypasses confirmation, not authorization or protection rules. Project-owned instances cannot be deleted with this standalone command.

Without `--wait`, acceptance does not mean the operation is complete. Creation waits for `READY`; deletion waits for deprovisioning or the exact previously authorized resource to disappear after accepted deletion. The default timeout is `20m`; units are `ms`, `s`, `m`, and `h`. `--timeout` requires `--wait`. A timeout stops observation, not the server operation. Error details include the last known instance; reconcile it with `list` before retrying a mutation.

Creation and deletion never change the saved default. Pending instances without a base URL can be observed through `list`; IDs are reported but are not selectors. After deleting a saved instance, replace its stale default with `use`.

### REST and GraphQL

```sh
aio commerce instance http GET '/V1/store/storeConfigs' --json
aio commerce instance http GET 'products?searchCriteria[pageSize]=5' --store default --json
aio commerce instance http POST orders --data @order.json --dry-run --json
aio commerce instance graphql 'query { __typename }' --json
aio commerce instance graphql @query.graphql --json
aio commerce instance http POST --graphql --data @query.graphql --json
```

REST paths are relative to the SDK's API prefix: `/V1` for SaaS or `/rest/<store>/V1` for PaaS. A leading `/V1/` is accepted without duplicating the prefix. Query parameters and tenant prefixes are preserved. `--store` selects the PaaS store path or SaaS Store header. Methods are GET, POST, PUT, PATCH, DELETE, and HEAD; GET/HEAD cannot carry a body.

`--data` accepts literal content or `@file`. GraphQL accepts a document or a JSON object containing `query`; HTTP GraphQL mode requires POST, `--data`, and no REST path. GraphQL uses the base URL's `/graphql` endpoint, not a REST prefix. GraphQL errors fail even when HTTP status is 200.

Arbitrary API mutations are never retried. Absolute paths, traversal, encoded separators, and redirects are rejected rather than forwarding credentials to a different destination. Responses redact authentication tokens and sensitive keys.

### Products, PaaS, and diagnostics

CCM discovery, creation, deletion, and resource details apply to managed SaaS instances; CCM does not enumerate or manage PaaS. An explicit PaaS URL can be saved with `use` and used for HTTP/GraphQL when the installation accepts the current aio IMS token. Integration/OAuth 1.0 authentication is not supported.

`open` supports ready Adobe Commerce as a Cloud Service instances advertising Commerce Admin. It does not substitute Optimizer Studio, Admin Console, or a guessed PaaS admin URL.

`doctor` uses read-only GraphQL `__typename`, REST store-configuration, and unauthenticated HEAD probes against advertised admin endpoints. Admin redirects are reported as reachable without following them; this is not an authenticated Admin authorization check. SaaS probes require matching advertised capabilities. Unsupported product capabilities and the unavailable public assets-health API are explicitly reported as `unsupported`, not as passed health checks. Supported checks that fail make the command fail. No guest carts, configuration changes, repairs, or internal health APIs are used.

## Automation and output

JSON success values are command-specific objects, for example:

```json
{ "instances": [] }
```

```json
{ "status": 200, "body": { "data": { "__typename": "Query" } } }
```

JSON errors have a stable envelope; optional `details` carry sanitized response or lifecycle diagnostics:

```json
{
  "error": {
    "code": "LOGIN_REQUIRED",
    "message": "A current aio IMS user login is required.",
    "hint": "Run aio login, then select the intended organization with aio console org select."
  }
}
```

Exit codes: `0` success, `1` operational/authentication/remote failure, `2` usage or missing required input, `3` not found, `4` wait timeout/cancellation or not ready. `where` reports missing selection with a successful `not-selected` result. An empty successful listing is distinct from an API error. HTTP results contain `status` and `body`; empty bodies are `null`, and non-JSON bodies remain strings.

`--dry-run` on `use`, `create`, `delete`, `http`, and `graphql` performs no remote mutation or context write. Read-only auth/discovery/metadata validation may occur. Creation previews are client-side checks, not guarantees of server acceptance. HTTP/GraphQL previews describe method, endpoint, path, and body presence without echoing request bodies or query-string values.

App associations, `instance apps`, top-level `commerce where`, ACPS projects, and configure commands are intentionally outside this plugin's instance workflow.

## Develop locally

No sibling app-plugin checkout is required.

```sh
pnpm install
pnpm check
pnpm build
pnpm run pack
./bin/dev.js commerce instance --help
```

`pnpm run pack` writes the tarball to `.local-testing/`, generates its oclif manifest, and removes the checkout's generated manifest afterwards. `pnpm run local:install` builds, packs, and installs **this plugin only** into your aio installation. Do not use it when an isolated package smoke test is wanted.

Tests isolate home/configuration and use synthetic credentials with intercepted HTTP requests. They do not verify live SaaS/PaaS permissions or provision resources. Use an authorized environment for any separate live compatibility checks.
