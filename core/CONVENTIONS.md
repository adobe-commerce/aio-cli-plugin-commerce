# aio commerce CLI conventions

The contract every `aio commerce` plugin and command follows, where a rule applies to it. Each plugin documents how its own commands apply these rules; this file holds only the rules.

Plugins never run each other's commands. The only state they share is the instance selection in aio's config (section 6).

When a rule changes, change it here, not in a copy. This package implements the rules that are the same for every plugin; its [README](README.md) says what it provides.

## 1. `--json`

- A command has `--json` only when a script uses its result. Each such command opts in with oclif's `static enableJsonFlag = true`; `run()` returns the result that is printed.
- A mutation result has one `outcome` field: a past-tense verb (`created`, `deleted`), `unchanged`, `accepted`, `started` or `planned`. The state of a run goes in `run.status`. A result also carries `timedOut` when it followed an operation, and `target` and `next` where they apply.
- A check command returns `{ "checks": [...] }`, each check as core's `Check` type defines it: a `name` that is its id, a `status` (`passed`, `failed`, `skipped` or `warning`), and what it found, how to fix it and whether a command fixes it. Its exit code stays the result: 1 when a check failed.
- Without `--json`, a command never prints JSON. It prints the human view of its result (section 7).

## 2. Exit codes and errors

| Code | Meaning |
| --- | --- |
| 0 | The state the user asked for holds: done now, or already true. A status read without `--follow` is 0 whatever the state it returns. |
| 1 | Failed, or the state differs from what the request needs (for example, it is set up for a different instance, or an operation ended `failed`), including network, service and auth failures. A check command with a failed check. |
| 2 | Usage: a bad or missing flag, or a required input missing with no terminal to prompt in. |
| 3 | Not found: the instance or resource the command acts on does not exist. |
| 4 | Not ready: `--follow` reached `--timeout` before the operation finished. The remote operation keeps going. |
| 130 | Interrupted: Ctrl-C, or No at a confirmation. Nothing was changed by the command after that point. |

- Every error sets its exit code explicitly; nothing relies on oclif's default (2).
- A command that starts an operation and finds the same kind of operation already running adopts it: exit 0 with that operation's id, and `--follow` follows it.
- A status read with `--follow` exits as the start would.
- Error codes are kebab-case and documented by the plugin. A known service code maps to a documented CLI code, with one fallback code per class of failure. The service's own code and message go in `details.service`: `{ "name", "code", "message" }`.
- Under `--json`, stdout holds exactly one JSON document: the result, or `{ "error": { "code", "message", "hint"?, "next": [{ "command", "argv" }], "retryable", "retryAfterMs"?, "details"? } }`. The error document goes to stdout too, so a script reads one document from one stream and tells a result from an error by the exit code or the `error` key. `next` holds the commands that recover, as a shell line and as argv. `retryable` says whether the same call may succeed later (`false` unless the plugin knows better), and `retryAfterMs` how long the service asked to wait. `details` holds data a script can use, such as the state of the resource, with the values of secret keys and bearer tokens replaced by `[redacted]`. Never a stack trace, token or credential.
- Without `--json`, a human error goes to stderr: the headline, its detail rows, a blank line, the hint, then each `next` command on its own line under its label. `details` never shows there; it goes only to `--json` and to `--verbose` diagnostics.
- An error nothing maps is `unexpected-error`: `Unexpected error in aio commerce <command>. This is a bug.`, with the plugin, aio and Node versions and where to report it. The original message shows only with `--verbose`.
- A parse error is `invalid-usage`, exit 2, with a one-line headline and the command's `--help` as its `next`.

## 3. Interactivity

- A command prompts only when stdin and stderr are both terminals, `--json` is off and the `CI` environment variable is unset. stdout may be piped.
- Prompts only fill a missing required input (such as the instance) or confirm a destructive step (deleting or detaching something). `-y, --yes` accepts confirmations only, never missing input or browser authorization.
- A confirmation names the action, its target and its effects, and adds `This cannot be undone.` when the step is irreversible. It defaults to No. A severe step may ask the user to type the target's name instead.
- No and Ctrl-C end the same way: exit 130, `Canceled. Nothing was changed.` on stderr, no JSON document.
- No terminal and a missing input: exit 2, `missing-input`, naming every missing flag and positional in one error (`details.missing`), before any write or install. The `next` command shows what to add. A flag that takes several values counts as given once it has one.
- A value the command can't use: exit 2, `invalid-input`, on a terminal too, before any prompt. The same error names every invalid value (`details.invalid`), with the values allowed where they are a list, and the missing inputs when no prompt can run.
- No terminal and no `-y` on a destructive step: exit 2, `confirmation-required`. The error names the action and the target, its `next` commands go on their own lines (a command that approves what was reviewed, such as `--plan <id>`, first, then `--dry-run` where the command has it, then `--yes`), and the JSON `details` carry `action`, `target`, `effects` and the command's own data, such as the `planId`.
- A destructive command with no terminal needs its target in argv. It never acts on a saved default.
- Prompts use `@clack/prompts`: `autocomplete` for selectors (it filters as you type), `confirm` for confirmations, `text` for typed input.

## 4. Long-running operations

- One flag, `--follow` (no short form; `-f` often means `--force`), on every command that starts or reads an asynchronous operation.
- Without `--follow`, a start returns as soon as the operation has begun (exit 0, its id in `--json`), and a status command reads the state once.
- A command whose own last step can only run after the operation succeeds may default `--follow` to true. `--no-follow` must still work: the command leaves a detached background process that follows the operation and runs that step, and running the command again finishes the job if that process died. Where no background process can start, as in CI, such a command follows by default or warns about what is left undone.
- With `--follow`, the command follows until a final state: success exits 0, failure exits 1 with the operation's error.
- `--timeout <duration>` (`90s`, `20m`, `1h`), default 5 minutes, applies to every command with `--follow`, and only with it: `--timeout` without `--follow` is `invalid-usage`, exit 2, except on a command that follows by default. A command that follows without these flags, such as a hook, has its own bound, and exits 0 at it when a background process keeps following. A timeout is a result, not an error: exit 4, and `--json` prints the latest state with `timedOut: true`. The human output shows the command that continues following on its own line. The remote operation keeps going.
- Ctrl-C during a follow: exit 130, the operation id and the command that continues following on stderr. The operation keeps going.
- Progress goes to stderr and shows that polling is alive. On a terminal, core redraws the current state on every poll (the operation's steps when the service reports them), with the local time of the last check and any retry in progress (`Retrying automatically (n of m)`). Without a terminal, it prints each change once and `Still <activity>.` after 30 quiet seconds. `--json` prints only the final document.
- Each read of a poll retries a request that can pass later: a network error, HTTP 408, 429, 500, 502, 503 or 504, and 413 with `Retry-After`. The wait between attempts doubles up to a limit, and a `Retry-After` from the service replaces it, capped at the same limit. A follow in the foreground gives up on a read after about 30 seconds of failed attempts, a background process after about 5 minutes. A read that runs out of retries, a request that times out, and any other failure stop the follow at once.
- When a background process keeps following, the timeout and interrupt messages say so and name its log file.

## 5. `--dry-run`

- On every command that changes remote state or the CLI's own context, except a start that has its own `preview` command: the preview already shows what the start would do.
- It runs every read and check the real command would (resolve the instance, auth, validate input) and stops before the first change. It only makes calls that change nothing on the service; a call that stores anything, even a plan, is not allowed.
- Exit codes are the same as a real run: 0 when the command would go ahead, 1, 2 or 3 when a check fails. It never asks for confirmation.
- The human output starts with the target as rows (organization, instance name, base URL and type, and the file for a command that changes local files), then each change as a sentence with the command's own verb (`Would create acme.`), its detail rows, and `This cannot be undone.` when it is irreversible. When the service did not validate the request, a note says the preview was only checked locally.
- With `--json`: `{ "dryRun": true, "target": { "org", "instance": { "id", "name", "baseUrl", "type" }, "file"? }, "changes": [{ "action", "resource", "id"?, "summary", "irreversible"? }], "note"? }`.
- `install`, `upgrade` and `unassociate` start from a reviewed plan with `--plan <id>`, the id their `preview` printed. The id is the consent, so they don't prompt.

## 6. Instance selection and login

- Order: an explicit instance, then the instance bound to the app project (its local `.aio`, written by `aio commerce app associate` through the instance plugin's `commerce:instance:bind` hook), then the global selection. Environment variables never take part. Never guess; a stale or inaccessible instance is an error, not a reason to switch.
- Inside the instance topic the instance is a positional (`aio commerce instance info <instance>`). Elsewhere it is `-i, --instance <instance>`. Either takes the instance's base URL, its tenant id, which the instance plugin looks up, or an alias saved on this computer, nothing else. When the instance was not given, the command prints it as a context line on stderr before the first request.
- A command that acts on an existing binding takes it as the source of truth: an explicit instance must match it (mismatch: exit 1), and it never falls back to the global selection.
- The instance plugin owns selection. A command of another plugin resolves its instance by running the instance plugin's oclif hook `commerce:instance:resolve` through `this.config.runHook`, with the instance the user gave, if any, and the folder whose `.aio` to read. The caller decides that folder, such as the root of its app project; the instance plugin never looks for one. The hook answers with the given instance, else the one bound in that `.aio`, else the global selection, and says which of the three it used. It never reads environment variables and never checks the organization: the caller compares the instance's organization with the one aio is logged in to, and validates the answer as input it doesn't own. oclif puts an error the hook throws in the `failures` of `runHook`'s result instead of throwing it. When the hook returns nothing or fails, the caller fails with a clear error. The hook's input, its answer and its errors are defined in its source, `plugins/aio-cli-plugin-commerce-instance/source/hooks/resolve.ts` in this repository.
- A command of another plugin binds an instance to a folder's `.aio`, or clears that binding, by running the instance plugin's oclif hook `commerce:instance:bind` the same way, with the folder and the instance's base URL. It looks the instance up with aio's login and never starts a login. It writes the entry the global selection holds, and refuses to replace a `.aio` that aio can't parse. Its errors land in the `failures` of `runHook`'s result, as `commerce:instance:resolve`'s do. Its input, answer and errors are defined in `plugins/aio-cli-plugin-commerce-instance/source/hooks/bind.ts` in this repository.
- The instance plugin stores the global selection and the aliases in aio's global config. Only it writes them, as its conventions say, in `plugins/aio-cli-plugin-commerce-instance/docs/conventions.md` in this repository.
- Aliases belong to the organization aio was logged in to when they were saved, as the selection does. Only that organization's aliases resolve and show, and an alias of another organization fails with an error that names it.
- The IMS organization is always the one logged in to the aio CLI. Tokens always come from `@adobe/aio-lib-ims` (`getToken` on the current context, else `cli`); plugins never implement a login. On a terminal, a missing login starts aio's browser login, as `aio app deploy` does, and what the login prints goes to stderr. Where a prompt can't run (section 3), it never starts: the command fails with exit 1, `not-logged-in`, and `aio login` as its `next`. In CI, `@adobe/aio-lib-ims-oauth` refuses an interactive login (`IMSOAUTHCLI_LOGIN_CI_ERROR`); core maps that to exit 1, `not-logged-in`, with a hint about server-to-server credentials.
- CI authenticates with `adobe/aio-apps-action`'s `oauth_sts` step, which puts a server-to-server token in the `cli` context (`AIO_IMS_CONTEXTS_CLI_ACCESS__TOKEN_TOKEN`), plus the project's `AIO_PROJECT_*` variables. The action records the token as expiring 30 minutes after it is generated, so docs say to run `oauth_sts` close to the steps that use it.

## 7. Output

- Results go to stdout as plain text: a table, detail rows, a bare id or a body as the service sent it. A table never cuts a cell. On a terminal it has a header and aligned columns, and the terminal wraps a line wider than itself; elsewhere it has no header and tab-separated, unpadded columns. A mutation prints a receipt on a terminal and only the new resource's id elsewhere.
- Messages, prompts and progress go to stderr through clack. Nothing else writes to stdout or stderr: no `console.*`, no oclif `this.log` or `this.warn`, no consola. Core's renderers and its follow progress are the only direct writers.
- Slow work before a result, such as service calls that a report waits for, shows a spinner on stderr that names its phase, only where a prompt could run, and clears it before the result. A list inside a message, or inside a check's message, has one item per indented line, with no bullets or tree glyphs. A check prints on one line a status glyph in its status's color, its label and what it found. A failed check or a warning adds one line per command that helps, its advice followed by the command in the command color, or its remediation when no command helps. Checks with a group print under the group's heading. The last line counts each status, failed first, and the checks a command can fix.
- A next step goes to stderr after a blank line, with no guide line above it, as its label and then its command on its own line.
- A next step's label is an order only when the step is required or fixes something, such as `Log in.`, and an optional step reads as an option, such as `To see the details, run`.
- Prose wraps between words at the terminal width, 80 columns when it is unknown or below 20. A URL, path, id, command or JSON block is never broken.
- In a message, backticks mark a command. A command on its own line shows in the command color without its backticks; ids, versions and URLs stay in the normal color. Text a service returned is cleaned of escape, control and bidi characters before it prints.
- Colors come from core's tokens (`command`, `success`, `warning`, `error`, `muted`), which users can change under `commerce` in aio's `theme.json`. Color never carries meaning alone. There is no color off a terminal, with `NO_COLOR`, or with `AIO_DISABLE_THEME`; `FORCE_COLOR` forces it. Help stays plain text.
- Diagnostics go through tslog, on stderr, only with `--verbose` or `DEBUG`. Secret keys (`token`, `apiKey`, `clientSecret` and similar) and bearer tokens are masked in every line.
- With `--json`, nothing human prints: no prompts, no messages, no progress. stdout holds only the JSON document; diagnostics stay on stderr.

## 8. Help

- A summary is one plain sentence that says what the command acts on. The description adds what the summary can't, such as defaults and side effects, and states which instance the command uses when none is given.
- Every leaf command has one to three examples covering distinct common jobs, with canonical names, long options and `<UPPER_CASE>` placeholders. A test runs each example through the parser.

## 9. Names

| Noun | Use | Never |
| --- | --- | --- |
| instance | A Commerce instance, in all copy. | tenant (except "tenant id", the SaaS identifier), CCM instance |
| organization | In prose; `Organization` as a label. | Org, IMS org, Console organization |
| app project | The folder of an App Builder app. "App Builder project" in full when the Console project is meant. | Commerce project, project alone |
| type | `saas` or `paas`. | env |

Verbs: `list` reads many resources, `info` reports every fact about one resource, or facts for support, `status` reads the state of a run, `doctor` runs checks. `create` and `delete` make and destroy a resource; `remove` detaches without destroying. `use` selects a default; `associate` binds the app project to an instance. A new command picks its verb from this list, or its plugin's docs add one.

Standard flags: `--instance` (short `-i`), `--json`, `--yes` (short `-y`), `--dry-run`, `--follow`, `--timeout`, `--plan <id>`, `--verbose`. Hooks and `sync` take `--extension <id>`. A plugin lists its own flags, short options, nouns and verbs in its docs.
