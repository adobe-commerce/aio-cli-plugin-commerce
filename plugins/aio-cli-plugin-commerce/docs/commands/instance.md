# Instance management

Reference for the `aio commerce instance` command family.

Connected instance commands reuse the current aio IMS user login and the globally selected Console organization, and store no separate Commerce credentials. aio renews an expiring login. Without a usable login, a command on a terminal starts aio's browser login; under `--json`, without a terminal or in CI it fails with `not-logged-in` instead. CCM discovery and lifecycle operations require organization access; `create options` and creation require manager permissions. Deletion also requires the backend deletion capability. CLI stage/prod selection determines the public CCM environment.

## Instance context

```sh
aio commerce instance use https://na1.api.commerce.adobe.com/NF6nRGbRhapozwbctLKHVm
aio commerce instance where --json
aio commerce instance info --json
```

`use` writes only this entry to the aio **global** configuration:

```json
{
  "commerce": {
    "instance": {
      "orgId": "selected-org@AdobeOrg",
      "baseUrl": "https://na1.api.commerce.adobe.com/NF6nRGbRhapozwbctLKHVm",
      "type": "saas",
      "tenantId": "NF6nRGbRhapozwbctLKHVm",
      "region": "NA",
      "environment": "PRODUCTION"
    }
  }
}
```

`use` reads `type` and `tenantId` from the base URL, and a SaaS instance's `region` and `environment` from its Commerce Cloud Manager record; no flag sets them. A host under `api.commerce.adobe.com` is SaaS, with any single name in front of it, such as `na1` or `eu1-production`. Any other host is PaaS. A PaaS entry holds only `orgId`, `baseUrl` and `type: "paas"`, and `use --json` and `where --json` print it that way. A default saved before these fields existed fails with `invalid-context` until you select it again.

The IMS organization comes from global `console.org.code`, not the numeric Developer Console `console.org.id`; it is not another Commerce selection. Changing organizations makes the old instance default unusable until you select an instance for the new organization. Local `.aio` values and environment overrides do not replace these two global selections.

For commands targeting an existing instance, resolution is:

1. The instance named in the command, `<instance>`.
2. The saved global instance for the current organization.
3. An interactive CCM selector, only when stdin and stdout are TTYs, JSON is off, and `CI` is unset.

An invalid, inaccessible, deleted, or organization-mismatched default fails rather than silently selecting something else. An explicit instance overrides that default without changing it. `use` without an instance always opens the selector, even if a default exists. In automation, name the instance explicitly or save a default first.

`<instance>` is a base URL or an alias saved on this computer. Anything else, such as a tenant ID or a name, fails with `invalid-instance`, exit code 2. REST resource URLs and GraphQL endpoint URLs are not base URLs. A SaaS base URL is the host followed by exactly one path segment, the tenant id. A SaaS URL with more than one name in front of `api.commerce.adobe.com`, or none, fails with `invalid-saas-host`, and one without a single tenant id segment fails with `invalid-saas-tenant`, both with exit code 2. Use the root reported by `list`, preserving its tenant/path prefix. HTTPS is required except for HTTP loopback development. Credentials, query strings, and fragments are prohibited in base URLs; trailing slashes are normalized.

An alias names an instance on this computer. `alias <instance> <name>` saves one without selecting the instance, `use <instance> --alias <name>` saves one with the selection, and `alias <name> --remove` removes one. An alias belongs to the organization aio is logged in to when it is saved, so the same name can name a different instance in each organization. Aliases live in aio's global configuration, never in a project's `.aio`. Only the current organization's aliases resolve, and `list` and `info` show only those. An alias that exists only in another organization fails with `alias-org-mismatch`, which names that organization.

`where` is entirely local: it does not authenticate, prompt, connect, or write. It reports the organization, the saved instance and whether they match. It shows no endpoints, since an instance's URLs come from Commerce Cloud Manager.

## Commands

Every instance command documented here except `open` accepts `--json`. Existing-instance commands take the instance as the `<instance>` argument, except `where`. `list` can filter by URL but does not resolve a default or prompt. `create` and `create options` do not select an existing instance.

| Command | Purpose and additional flags |
| --- | --- |
| `instance list` / `instance ls` | Current-org CCM instances; `--product`, `--state`. A pending instance shows the base URL it gets from its cell. |
| `instance info` | Every fact about one SaaS instance: its CCM record, environment, region, base, Admin, Experience, GraphQL and API URLs, aliases and selection. For Adobe Commerce Optimizer the Admin URL is its Studio and the API URL its catalog; `--follow`, `--timeout`. |
| `instance create options` | Each region, product and environment the organization can create instances with, the cloud providers and data packs it offers, and the credits left when Commerce Cloud Manager reports them. |
| `instance use` | Save an explicit instance or interactively select an accessible CCM instance; `--alias`, `--dry-run`. |
| `instance alias` | Name an instance with an alias on this computer, or remove one with `--remove`; `--dry-run`. |
| `instance where` | Inspect the stored selection and its organization relationship without connecting. |
| `instance open` | Open the Commerce Admin, or the Optimizer Studio of Adobe Commerce Optimizer, in Experience Cloud, on a terminal, and print its URL. Scripts get the URL from `instance info --json`. |
| `instance create` | Create one standalone SaaS instance; options below. |
| `instance delete` | Delete one authorized standalone CCM instance; `--yes` / `-y`, `--follow`, `--timeout`, `--dry-run`. |
| `instance doctor` | Read-only diagnostics; `--checks graphql,api,admin`. |

Prefix commands above with `aio commerce`. Use `--help` for complete flag usage.

### Creation and deletion

```sh
aio commerce instance create options --json
aio commerce instance create --name example --environment sandbox --region <region-code> --dry-run --json
aio commerce instance create --name example --environment sandbox --region <region-code> --follow --timeout 20m --json
aio commerce instance create --name optimizer --product aco --environment sandbox --region <region-code> --json
aio commerce instance delete https://na1.api.commerce.adobe.com/NF6nRGbRhapozwbctLKHVm --yes --follow --json
```

Creation supports `--name`, `--product`, `-e, --environment sandbox|production` (alias `--env`), `--region`, `--cloud-provider aws|azure` (the only one the region offers, else `aws`), `--data-pack`, `--description`, `--follow`, `--timeout`, and `--dry-run`. The default product is `accs`, Adobe Commerce as a Cloud Service; `aco`, Adobe Commerce Optimizer, is also supported. Product, environment, region, cloud provider and data pack compatibility is validated against what `create options` shows. Missing name, environment, or region can be prompted only under the interaction conditions above; all must be supplied otherwise. `-y` accepts a confirmation, never missing input.

Deletion asks to confirm the instance's name and base URL, No by default; a No exits 130 and changes nothing. Automation must pass `--yes`; it bypasses confirmation, not authorization or protection rules. Project-owned instances cannot be deleted with this standalone command.

Without `--follow`, acceptance does not mean the operation is complete. Creation follows until `READY`; deletion follows until deprovisioning or the exact previously authorized resource disappears after accepted deletion. `info --follow` observes the selected tenant's status without submitting a mutation. The default timeout is `5m`; units are `ms`, `s`, `m`, and `h`. `--timeout` requires `--follow`.

A timeout stops observation, not the server operation. It returns the latest instance, `completed: false` and `timedOut: true`, with exit 4 rather than an error envelope. Outside `--json`, stderr names the command that continues following. A new instance has its base URL from its creation, so the command that continues following names it by that URL. Never resubmit creation merely because observation timed out.

Following redraws the current state and last-check time on a terminal. Without a terminal, it prints state changes and a heartbeat after 30 quiet seconds. Progress goes to stderr; under `--json` there is none, and stdout holds only the final document. Each poll read retries a network error and HTTP 429, 500, 502, 503 or 504 for about 30 seconds, following `Retry-After` up to 7 seconds per wait; other failures stop immediately. No mutation is retried. Ctrl-C while following exits 130 and names the tenant ID and the command that continues on stderr; at a prompt, it exits 130 without an error.

Creation never changes the saved default. Deleting the saved instance clears its selection: the global one, or the binding in the current folder's `.aio` when the instance came from there. A new instance has its base URL from its creation, so even a pending one can be named, selected and aliased; IDs are reported but are not selectors.

### Products, PaaS, and diagnostics

CCM discovery, creation, deletion, and resource details apply to managed SaaS instances; CCM does not enumerate or manage PaaS. An explicit PaaS URL can be saved with `use`. Integration/OAuth 1.0 authentication is not supported.

`open` opens the Commerce Admin of a ready Adobe Commerce as a Cloud Service instance, and the Optimizer Studio of a ready Adobe Commerce Optimizer or catalog instance. It does not open Admin Console or a guessed PaaS admin URL.

`doctor` uses a read-only storefront GraphQL `storeConfig` query (`__typename` for Optimizer), REST store-configuration, and an unauthenticated HEAD request to the Admin URL of an Adobe Commerce as a Cloud Service instance. Admin redirects are reported as reachable without following them; this is not an authenticated Admin authorization check. A SaaS instance must be ready, or `doctor` fails with `instance-not-ready`, as `open` does. Checks a product doesn't have are reported as `skipped`, with the reason as the check's `message`, not as passed health checks. A failed check makes the command exit 1, and `--json` still prints the checks. No guest carts, configuration changes, repairs, or internal health APIs are used.

## Automation and output

JSON success values are command-specific objects, for example:

```json
{ "instances": [] }
```

JSON errors have a stable envelope; optional `details` carry sanitized response or lifecycle diagnostics:

```json
{
  "error": {
    "code": "not-logged-in",
    "message": "aio is not logged in.",
    "hint": "Run `aio login`, then try again."
  }
}
```

Exit codes: `0` success, `1` operational/authentication/remote failure, `2` usage or missing required input, `3` not found, `4` follow timeout, `130` interruption. A single status read that is still pending exits 0, and `open` and `doctor` on an instance that isn't ready exit 1. `where` reports missing selection with a successful `not-selected` result. An empty successful listing is distinct from an API error.

Native oclif JSON output contains one document on stdout. Without `--json`, results go to stdout as rows or a table (tab-separated off a terminal), and human errors go to stderr without their `details`. `--verbose` or `DEBUG` enables masked tslog diagnostics on stderr.

`--dry-run` on `use`, `create` and `delete` runs the real command's authentication, resolution and validation checks, then stops before mutation or context writes. Previews are not guarantees of server acceptance or permissions.

All previews return this shape; an unassigned or unmanaged ID/name is `null`. Local selection previews also identify the global config file in `target.file`. Human previews show the target or file before the changes.

```json
{
  "dryRun": true,
  "target": {
    "org": "selected-org@AdobeOrg",
    "instance": {
      "id": null,
      "name": null,
      "baseUrl": "https://shop.example.com"
    }
  },
  "changes": [{ "action": "select", "resource": "commerce.instance" }]
}
```

### Error codes

CLI-owned codes are kebab-case. CCM HTTP failures use `ccm-<status>`; the service's own code and message, else the HTTP status, are in `details.service`. `retryable` is true only for a read that failed with 429, a 5xx or a network error, and `retryAfterMs` carries `Retry-After`.

| Area | Codes |
| --- | --- |
| Input and context | `invalid-usage`, `missing-input`, `confirmation-required`, `cancelled`, `invalid-instance`, `invalid-instance-url`, `invalid-saas-host`, `invalid-saas-tenant`, `invalid-context`, `org-required`, `org-mismatch`, `alias-org-mismatch`, `no-selectable-instance` |
| Authentication | `not-logged-in`, `login-env-mismatch` |
| Discovery and navigation | `instance-not-found`, `instance-forbidden`, `instance-not-ready` |
| CCM transport | `ccm-unreachable`, `ccm-<status>`, `invalid-ccm-response`, `ccm-org-mismatch`, `ccm-target-mismatch` |
| Lifecycle | `invalid-product`, `invalid-create-input`, `invalid-data-pack`, `no-available-values`, `no-credits`, `project-owned-instance`, `operation-failed` |
| Diagnostics | `invalid-request`, `commerce-unreachable`, `commerce-http-error`, `invalid-graphql-response`, `graphql-error`, `unexpected-error` |

### Retained policy decisions

This implementation saves the global instance as `{orgId, baseUrl, type, tenantId, region, environment}` and keeps support for fully specified noninteractive lifecycle commands. The global schema differs from the instance keys in [the CLI conventions](../../../../core/CONVENTIONS.md). Tokens come from the current IMS context, falling back to `cli` only when no context is selected, and the login follows the conventions.

CCM has no established exact-operation identity/adoption contract here. A conflict remains a failure, not permission to assume an unrelated operation is the same one.

App associations, `instance apps`, top-level `commerce where`, ACPS projects, and configure commands are not included in this implementation. These are current coverage limits, not exclusions from the package's broader Commerce scope.
