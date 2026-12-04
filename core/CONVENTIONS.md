# aio commerce CLI conventions

The contract every `aio commerce` plugin and command follows, where a rule applies to it. Each plugin documents how its own commands apply these rules; this file holds only the rules.

Plugins never run each other's commands. The only state they share is the global instance default in aio's config (section 6).

When a rule changes, change it here, not in a copy. This package implements the rules that are the same for every plugin; its [README](README.md) says what it provides.

## 1. `--json`

A command gets `--json` when its result is something a script uses next: data for reads, or what an operation produced (an id, a run, a plan, a final status, a dry-run preview). A command whose only result is "done" does not get it, and neither does a check whose exit code is the result. Each command opts in with oclif's `static enableJsonFlag = true`; `run()` returns the result that is printed.

## 2. Exit codes and errors

| Code | Meaning |
| --- | --- |
| 0 | The state the user asked for holds: done now, or already true. A status read that shows an operation still in progress is also 0. |
| 1 | Failed, or the state differs from what the request needs (for example, it is set up for a different instance, or an operation ended `failed`), including network, service and auth failures. |
| 2 | Usage: a bad or missing flag, or a required input missing with no terminal to prompt in. |
| 3 | Not found: the instance or resource the command acts on does not exist. |
| 4 | Not ready: `--follow` reached `--timeout` before the operation finished. The remote operation keeps going. |

- Every error sets its exit code explicitly; nothing relies on oclif's default (2).
- A command that starts an operation and finds the same kind of operation already running adopts it: exit 0 with that operation's id, and `--follow` follows it.
- Under `--json`, stdout holds exactly one JSON document: the result, or `{ "error": { "code", "message", "hint"?, "details"? } }`. The base command prints errors itself so the shape stays fixed. `code` is kebab-case; codes from a service pass through unchanged and the CLI's own codes use the same style. Codes are documented. `details` holds data a script can use, such as the state of the resource, with the values of secret keys and bearer tokens replaced by `[redacted]`. Never a stack trace, token or credential.
- Without `--json`, a human error goes to stderr: the message, then the hint on its own line. clack's `log` functions take an `output` stream, so the base command passes `process.stderr` for errors.
- With `--json`, a "nothing to do" result says what happened, e.g. `{ "kind": "already-current", "version": "2.1.0" }`.

## 3. Interactivity

- A command prompts only when stdin and stdout are both TTYs, `--json` is off and the `CI` environment variable is unset.
- Prompts only fill a missing required input (e.g. an instance selector) or confirm a destructive step (deleting or detaching something). `-y` accepts confirmations only, never missing input or browser authorization.
- No terminal and a missing input: exit 2, `missing-input`, the hint names the flag. No terminal and no `-y` on a destructive step: exit 2, `confirmation-required`, the hint says to add `-y`. The confirmation shows the target the step acts on (org and instance).
- Ctrl-C at a prompt: exit 130, no error output.
- Prompts use `@clack/prompts`: `autocomplete` for selectors (it filters as you type), `confirm` for confirmations.

## 4. Long-running operations

- One flag, `--follow` (no short form; `-f` often means `--force`), on every command that starts or reads an asynchronous operation.
- Without `--follow`, a start returns as soon as the operation has begun (exit 0, its id in `--json`), and a status command reads the state once.
- A command whose own last step can only run after the operation succeeds may default `--follow` to true. `--no-follow` must still work: the command leaves a detached background process that follows the operation and runs that step, and running the command again finishes the job if that process died.
- With `--follow`, the command follows until a final state: success exits 0, failure exits 1 with the operation's error as `code` and `hint`.
- `--timeout <duration>` (`90s`, `20m`, `1h`), default 5 minutes, applies to every command with `--follow`, and only with it: `--timeout` without `--follow` is `invalid-usage`, exit 2, except on a command that follows by default. A timeout is a result, not an error: exit 4, and `--json` prints the latest state with the operation id. The human hint shows the command that continues following. The remote operation keeps going.
- Ctrl-C during `--follow`: exit 130, the operation id on stderr.
- Progress shows that polling is alive. On a terminal, the command redraws the current state on every poll (the operation's steps when the service reports them), with the time of the last check and any retry in progress. Without a terminal, it prints a line when the state changes and a short heartbeat line every 30 seconds. `--json` prints only the final document.
- Polling retries failures that can pass (network errors, timeouts, rate limits, 5xx) and gives up after a fixed number in a row. Any other failure stops it at once.

## 5. `--dry-run`

- On every command that changes remote state or the CLI's own context, except a start that has its own `preview` command: the preview already shows what the start would do.
- It runs every read and check the real command would (resolve the instance, auth, validate input) and stops before the first change. It only makes calls that change nothing on the service; a call that stores anything, even a plan, is not allowed.
- Exit codes are the same as a real run: 0 when the command would go ahead, 1, 2 or 3 when a check fails. It never asks for confirmation.
- The terminal output starts with the target (org, instance id and name), then what would change. A command that only changes local files names the file instead of an org and instance. With `--json`: `{ "dryRun": true, "target": { "org", "instance": { "id", "name" } }, "changes": [ { "action", "resource", "id"? } ] }`. When the service did not validate the request, the human output says the preview was only checked locally.

## 6. Instance selection

- Order: an explicit `--instance`, then the instance the current project is bound to (when the plugin has such a binding), then the global default. Never guess; a stale or inaccessible instance is an error, not a reason to switch.
- A command that acts on an existing binding takes it as the source of truth: an explicit `--instance` must match it (mismatch: exit 1), and it never falls back to the global default.
- The global default lives in aio's config through `@adobe/aio-lib-core-config`, under `commerce.instance`. It always has `orgId` (the IMS org it was selected for), `baseUrl` and `type` (`saas` or `paas`). A SaaS entry also has `tenantId`, `region` and `environment` (`prod`, `qa`, `stage` or `sandbox`); a PaaS entry has none of them. `aio commerce instance use` reads `type` and the SaaS fields from the base URL; no flag sets them. An entry without `type` was saved before these fields existed and is invalid until the instance is selected again. Only the facade writes the entry; other plugins read it directly.
- The IMS org is always the org logged in to the aio CLI. Tokens always come from `@adobe/aio-lib-ims` (`getToken` on the current context, else `cli`); plugins never implement a login. On a terminal, a missing login starts aio's browser login, as `aio app deploy` does, and what the login prints goes to stderr. Where a prompt can't run (section 3), it never starts: the command fails with exit 1, `not-logged-in`. In CI, `@adobe/aio-lib-ims-oauth` refuses an interactive login (`IMSOAUTHCLI_LOGIN_CI_ERROR`, detected with `ci-info`); the base command maps that to exit 1, `not-logged-in`, with a hint about server-to-server credentials.
- CI authenticates with `adobe/aio-apps-action`'s `oauth_sts` step, which puts a server-to-server token in the `cli` context (`AIO_IMS_CONTEXTS_CLI_ACCESS__TOKEN_TOKEN`), plus the project's `AIO_PROJECT_*` variables. The action records the token as expiring 30 minutes after it is generated, so docs say to run `oauth_sts` close to the steps that use it.
- Creating and deleting Commerce instances in CI is not supported.

## 7. Output

- Every plugin uses `@clack/prompts` for everything a person reads and `tslog` for diagnostics. Apart from the `--json` document the base command prints and the live progress display, nothing else writes to stdout or stderr: no `console.*`, no oclif `this.log`/`this.warn`, no consola. The progress display may write to the terminal directly, because clack has no in-place redraw of several lines.
- Human output: prompts, `log.info/success/warn/error/step`, `spinner`, `note`.
- Diagnostics go through tslog, on stderr, only with `--verbose` or `DEBUG`. tslog masks secret keys (`token`, `apiKey`, `clientSecret` and similar) in every line.
- With `--json` the base command never calls clack: no prompts, no spinner, no human lines. stdout holds only the JSON document; tslog stays on stderr.
