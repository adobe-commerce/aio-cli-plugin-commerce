# Instance management

Reference for the `aio commerce instance` command family.

Connected instance commands reuse the current aio IMS user login and the globally selected Console organization, and store no separate Commerce credentials. aio renews an expiring login. Without a usable login, a command on a terminal starts aio's browser login; under `--json`, without a terminal or in CI it fails with `not-logged-in` instead. CCM discovery and lifecycle operations require organization access; metadata and creation require manager permissions. Deletion also requires the backend deletion capability. CLI stage/prod selection determines the public CCM environment.

## Instance context

```sh
aio commerce instance use --instance https://na1.api.commerce.adobe.com/NF6nRGbRhapozwbctLKHVm
aio commerce instance where --json
aio commerce instance get --json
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
      "region": "na1",
      "environment": "prod"
    }
  }
}
```

`use` reads `type`, `tenantId`, `region` and `environment` from the base URL; no flag sets them. A host under `api.commerce.adobe.com` is SaaS: `<region>.api.commerce.adobe.com` for production, or `<region>-qa`, `<region>-stage` or `<region>-sandbox` in place of `<region>`, where a region is two letters and a number, such as `na1`. Any other host is PaaS. A PaaS entry holds only `orgId`, `baseUrl` and `type: "paas"`, because aio's configuration drops keys whose value is null; commands read the missing fields as null. A default saved before these fields existed fails with `invalid-context` until you select it again.

The IMS organization comes from global `console.org.code`, not the numeric Developer Console `console.org.id`; it is not another Commerce selection. Changing organizations makes the old instance default unusable until you select an instance for the new organization. Local `.aio` values and environment overrides do not replace these two global selections.

For commands targeting an existing instance, resolution is:

1. Explicit `--instance <base-url>`.
2. The saved global instance for the current organization.
3. An interactive CCM selector, only when stdin and stdout are TTYs, JSON is off, and `CI` is unset.

An invalid, inaccessible, deleted, or organization-mismatched default fails rather than silently selecting something else. An explicit URL overrides that default without changing it. `use` without a URL always opens the selector, even if a default exists. In automation, pass a URL explicitly or save a default first.

Only base URLs are accepted: no tenant IDs, names, REST resource URLs, or GraphQL endpoint URLs. A SaaS base URL is the host followed by exactly one path segment, the tenant id. A SaaS URL with another host shape fails with `invalid-saas-host`, and one without a single tenant id segment fails with `invalid-saas-tenant`, both with exit code 2. Use the root reported by `list`, preserving its tenant/path prefix. HTTPS is required except for HTTP loopback development. Credentials, query strings, and fragments are prohibited in base URLs; trailing slashes are normalized.

`where` is entirely local: it does not authenticate, prompt, connect, or write. It reports the stored organization, selected organization, relationship status, and locally derived endpoints. These endpoints are not remotely verified.

## Commands

Every instance command documented here accepts `--json`. Existing-instance commands accept `--instance` except `where`. `list` can filter by URL but does not resolve a default or prompt. `metadata` and `create` do not select an existing instance.

| Command | Purpose and additional flags |
| --- | --- |
| `instance list` / `instance ls` | Current-org CCM instances; `--product`, `--state`, `--instance`. Pending resources remain visible even without URLs. |
| `instance get` | Details for the authorized CCM instance matching the selected URL; `--follow`, `--timeout`. |
| `instance metadata` | Available creation regions, products, environment types, and data packs. |
| `instance use` | Save an explicit URL or interactively select an accessible CCM instance; `--dry-run`. |
| `instance where` | Inspect the stored selection and its organization relationship without connecting. |
| `instance open` | Open supported Commerce Admin in Experience Cloud; `--json` returns its destination without opening a browser. |
| `instance create` | Create one standalone SaaS instance; options below. |
| `instance delete` | Delete one authorized standalone CCM instance; `--yes` / `-y`, `--follow`, `--timeout`, `--dry-run`. |
| `instance http METHOD [PATH]` | Send a REST request; `--data`, `--store`, `--graphql`, `--admin`, `--dry-run`. |
| `instance graphql QUERY` | Send a GraphQL query or mutation; `--admin`, `--dry-run`. |
| `instance doctor` | Read-only diagnostics; `--checks graphql,rest,admin,assets`. |

Prefix commands above with `aio commerce`. Use `--help` for complete flag usage.

### Creation and deletion

```sh
aio commerce instance metadata --json
aio commerce instance create --name example --type sandbox --region <region-code> --dry-run --json
aio commerce instance create --name example --type sandbox --region <region-code> --follow --timeout 20m --json
aio commerce instance create --name optimizer --product COMMERCE_OPTIMIZER --type sandbox --region <region-code> --json
aio commerce instance delete --instance https://na1.api.commerce.adobe.com/NF6nRGbRhapozwbctLKHVm --yes --follow --json
```

Creation supports `--name`, `--product`, `--type sandbox|production`, `--region`, `--data-pack`, `--description`, `--follow`, `--timeout`, and `--dry-run`. The default product is `COMMERCE_AS_A_CLOUD_SERVICE`; `COMMERCE_OPTIMIZER` is also supported. Product/type/region/data-pack compatibility is validated against current metadata. Missing name, type, or region can be prompted only under the interaction conditions above; all must be supplied otherwise. `-y` accepts a confirmation, never missing input.

Deletion confirms the organization, canonical tenant ID, and name. Automation must pass `--yes`; it bypasses confirmation, not authorization or protection rules. Project-owned instances cannot be deleted with this standalone command.

Without `--follow`, acceptance does not mean the operation is complete. Creation follows until `READY`; deletion follows until deprovisioning or the exact previously authorized resource disappears after accepted deletion. `get --follow` observes the selected tenant's status without submitting a mutation. The default timeout is `5m`; units are `ms`, `s`, `m`, and `h`. `--timeout` requires `--follow`.

A timeout stops observation, not the server operation. It returns the latest instance, `completed: false`, `timedOut: true`, and a resume hint, with exit 4 rather than an error envelope. If provisioning has not advertised a URL yet, use `list --json` to locate the reported canonical ID and retrieve its URL before resuming `get --follow`. Never resubmit creation merely because observation timed out.

Following redraws the current state and last-check time on a terminal. Without a terminal, it prints state changes and a heartbeat every 30 seconds; JSON prints only the final document. Transient poll reads retry up to three consecutive times, respecting bounded `Retry-After` delays; other failures stop immediately. No mutation is retried. Ctrl-C while following exits 130 and reports the exact tenant identity on stderr; at a prompt, it exits 130 without an error.

Creation and deletion never change the saved default. Pending instances without a base URL can be observed through `list`; IDs are reported but are not selectors. After deleting a saved instance, replace its stale default with `use`.

### REST and GraphQL

```sh
aio commerce instance http GET '/V1/store/storeConfigs' --json
aio commerce instance http GET 'products?searchCriteria[pageSize]=5' --store default --json
aio commerce instance http POST orders --data @order.json --dry-run --json
aio commerce instance graphql 'query { __typename }' --json
aio commerce instance graphql @query.graphql --json
aio commerce instance graphql 'query { __typename }' --admin --json
aio commerce instance http POST --graphql --data @query.graphql --json
```

REST paths are relative to the SDK's API prefix: `/V1` for SaaS or `/rest/<store>/V1` for PaaS. A leading `/V1/` is accepted without duplicating the prefix. Query parameters and tenant prefixes are preserved. `--store` selects the PaaS store path or SaaS Store header. Methods are GET, POST, PUT, PATCH, DELETE, and HEAD; GET/HEAD cannot carry a body.

`--data` accepts literal content or `@file`. GraphQL accepts a document or a JSON object containing `query`; HTTP GraphQL mode requires POST, `--data`, and no REST path. GraphQL uses the base URL's `/graphql` endpoint, not a REST prefix. GraphQL errors fail even when HTTP status is 200.

On SaaS, `/graphql` is the public storefront API, which rejects IMS tokens, so it is called without your login. `--store` sets its `Store` header; without it the instance default store applies. `--admin` sends the query to the SaaS `/admin/graphql` endpoint with your aio IMS login instead. On PaaS, GraphQL always sends the IMS token to `/graphql`, and `--admin` is rejected.

Arbitrary API mutations are never retried. Absolute paths, traversal, encoded separators, and redirects are rejected rather than forwarding credentials to a different destination. Responses redact authentication tokens and sensitive keys.

### Products, PaaS, and diagnostics

CCM discovery, creation, deletion, and resource details apply to managed SaaS instances; CCM does not enumerate or manage PaaS. An explicit PaaS URL can be saved with `use` and used for HTTP/GraphQL when the installation accepts the current aio IMS token. Integration/OAuth 1.0 authentication is not supported.

`open` supports ready Adobe Commerce as a Cloud Service instances advertising Commerce Admin. It does not substitute Optimizer Studio, Admin Console, or a guessed PaaS admin URL.

`doctor` uses a read-only storefront GraphQL `storeConfig` query (`__typename` for Optimizer), REST store-configuration, and unauthenticated HEAD probes against advertised admin endpoints. Admin redirects are reported as reachable without following them; this is not an authenticated Admin authorization check. SaaS probes require matching advertised capabilities. Unsupported product capabilities and the unavailable public assets-health API are explicitly reported as `unsupported`, not as passed health checks. Supported checks that fail make the command fail. No guest carts, configuration changes, repairs, or internal health APIs are used.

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
    "code": "not-logged-in",
    "message": "aio is not logged in.",
    "hint": "Run `aio login`, then try again."
  }
}
```

Exit codes: `0` success, `1` operational/authentication/remote failure, `2` usage or missing required input, `3` not found, `4` follow timeout or not ready, `130` interruption. A single status read that is still pending exits 0. `where` reports missing selection with a successful `not-selected` result. An empty successful listing is distinct from an API error. HTTP results contain `status` and `body`; empty bodies are `null`, and non-JSON bodies remain strings.

Native oclif JSON output contains one document on stdout. Human errors and sanitized details go only to stderr. `--verbose` or `DEBUG` enables masked tslog diagnostics on stderr. The interruption identity is a control record on stderr even without verbose diagnostics.

`--dry-run` on `use`, `create`, `delete`, `http`, and `graphql` runs the real command's authentication, resolution and validation checks, then stops before mutation or context writes. HTTP/GraphQL previews require a usable login but never send the proposed API request. Previews are not guarantees of server acceptance or permissions. HTTP/GraphQL previews describe method, endpoint, path, and body presence without echoing request bodies or query-string values.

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
  "changes": [{ "action": "request", "resource": "rest", "method": "POST" }]
}
```

### Error codes

CLI-owned codes are kebab-case. Explicit service codes pass through unchanged; otherwise CCM HTTP failures use `ccm-<status>`.

| Area | Codes |
| --- | --- |
| Input and context | `invalid-usage`, `missing-input`, `confirmation-required`, `cancelled`, `invalid-instance-url`, `invalid-saas-host`, `invalid-saas-tenant`, `invalid-context`, `org-required`, `org-mismatch`, `no-selectable-instance` |
| Authentication | `not-logged-in`, `login-env-mismatch` |
| Discovery and navigation | `instance-not-found`, `ambiguous-instance`, `instance-forbidden`, `admin-unsupported`, `instance-not-ready` |
| CCM transport | `ccm-unreachable`, `ccm-<status>`, `invalid-ccm-response`, `ccm-org-mismatch`, `ccm-target-mismatch` |
| Lifecycle | `invalid-product`, `invalid-create-input`, `invalid-data-pack`, `no-available-values`, `project-owned-instance`, `operation-failed`, `follow-cancelled` |
| API and diagnostics | `invalid-request`, `commerce-unreachable`, `commerce-http-error`, `invalid-graphql-response`, `graphql-error`, `invalid-checks`, `doctor-failed`, `unexpected-error` |

### Retained policy decisions

This implementation saves the global instance as `{orgId, baseUrl, type, tenantId, region, environment}` and keeps support for fully specified noninteractive lifecycle commands. The global schema differs from the instance keys in [the CLI conventions](../../../../core/CONVENTIONS.md). Tokens come from the current IMS context, falling back to `cli` only when no context is selected, and the login follows the conventions.

CCM has no established exact-operation identity/adoption contract here. A conflict remains a failure, not permission to assume an unrelated operation is the same one.

App associations, `instance apps`, top-level `commerce where`, ACPS projects, and configure commands are not included in this implementation. These are current coverage limits, not exclusions from the package's broader Commerce scope.
