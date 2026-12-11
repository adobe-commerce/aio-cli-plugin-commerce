# aio commerce CLI conventions

The contract every `aio commerce` plugin and command follows, where a rule applies to it. This file holds only the rules every plugin shares. Each plugin's docs say how its commands apply them, and list its own flags, nouns, verbs and error codes.

Plugins never run each other's commands. The only state they share is the instance selection in aio's config (section 6).

When a rule changes, change it here, not in a copy. The core package, `@adobe/aio-cli-lib-commerce`, implements the rules that are the same for every plugin, and its code defines the shapes this file names, such as the `--json` error document. Its [README](core/README.md) says what it provides.

## 1. `--json`

- A command has `--json` only when a script uses its result. A command whose exit code is its whole answer has none. A command opts in with oclif's `enableJsonFlag`, and `run()` returns the result that is printed.
- A mutation result has one `outcome` field: a past-tense verb such as `created` or `deleted`, `unchanged`, `accepted`, `started` or `planned`. The state of a run goes in `run.status`, never in `outcome`. A result names its target where one applies, and a result that followed an operation says whether it timed out.
- A successful result carries no next steps. A check command's result keeps them: each check names the commands that fix or help with what it found.
- A check command returns its checks as core's `Check` type defines them. Its exit code stays the result: 1 when a check failed.
- Without `--json`, a command never prints JSON. It prints the human view of its result (section 7).

## 2. Exit codes and errors

Core defines the exit codes. Every plugin uses them with these meanings:

| Code | Meaning |
| --- | --- |
| 0 | The state the user asked for holds: done now, or already true. A status read without `--follow` is 0 whatever the state it returns. |
| 1 | Failed, or the state differs from what the request needs (for example, it is set up for a different instance, or an operation ended `failed`), including network, service and auth failures. A check command with a failed check. |
| 2 | Usage: a bad or missing flag, or a required input missing with no terminal to prompt in. |
| 3 | Not found: the instance or resource the command acts on does not exist. |
| 4 | Not ready: `--follow` reached `--timeout` before the operation finished. The remote operation keeps going. |
| 130 | Interrupted: Ctrl-C, or No at a confirmation. Nothing was changed by the command after that point. |

- Every error sets its exit code explicitly; nothing relies on oclif's default.
- A command that starts an operation and finds the same kind of operation already running adopts it: exit 0 with that operation's id, and `--follow` follows it.
- A status read with `--follow` exits as the start would.
- Error codes are kebab-case. A known service code maps to a CLI code, with one fallback code per class of failure. The service's own code and message go in `details.service`.
- Under `--json`, stdout holds exactly one JSON document: the result, or the error document under an `error` key, whose shape core's failure output defines. The error document goes to stdout too, so a script reads one document from one stream and tells a result from an error by the exit code or the `error` key. Besides the code and the message, it holds the commands that recover, whether the same call may succeed later, and `details`, data a script can use, such as the state of the resource, with secret values masked. Never a stack trace, token or credential.
- Without `--json`, a human error goes to stderr: the headline, its detail rows, a blank line, the hint, then each recovery command on its own line under its label. `details` never shows there; it goes only to `--json` and to `--verbose` diagnostics.
- An error or a check that can only guess its cause, such as a refusal that may come from a missing permission, never states one. It names its possible causes as questions, under the error's headline or the check's line and in the `--json` document, and none of its next steps assumes one of them. A message that reports a result it can only guess the cause of, such as "not associated" for a workspace id that may be wrong, asks its possible causes the same way, as lines under it.
- An error nothing maps is `unexpected-error`, reported as a bug with the plugin, aio and Node versions and where to report it. Its own message shows only with `--verbose`.
- A parse error is `invalid-usage`, exit 2, with a one-line headline and the command's `--help` as its next step.

## 3. Interactivity

- A command prompts only when stdin and stderr are both terminals, `--json` is off and the `CI` environment variable is unset. stdout may be piped.
- Prompts only fill a missing required input (such as the instance) or confirm a destructive step (deleting or detaching something). `-y, --yes` accepts confirmations only, never missing input or browser authorization.
- A confirmation names the action, its target and its effects, and says when the step can't be undone. It defaults to No. A severe step may ask the user to type the target's name instead.
- No and Ctrl-C end the same way: exit 130, a line on stderr that says nothing was changed, and no JSON document.
- No terminal and a missing input: exit 2, `missing-input`, naming every missing flag and positional in one error, before any write or install. Its next step shows what to add. A flag that takes several values counts as given once it has one.
- A value the command can't use: exit 2, `invalid-input`, on a terminal too, before any prompt. The same error names every invalid value, with the values allowed where they are a list, and the missing inputs when no prompt can run. A flag with a list of values takes them in any case. It may also take older values that help and completion don't list, such as statuses a service still holds for old records; the error never lists those.
- No terminal and no `-y` on a destructive step: exit 2, `confirmation-required`. The error names the action and the target, and its next commands go on their own lines: a command that approves what the user already reviewed first, where the command has one, then `--dry-run` where the command has it, then `--yes`. Its `details` describe the step for a script or an agent to show a person.
- A destructive command with no terminal needs its target in argv. It never acts on a saved default.
- Prompts use `@clack/prompts`: `autocomplete` for selectors (it filters as you type), `confirm` for confirmations, `text` for typed input.

## 4. Long-running operations

- One flag, `--follow` (no short form; `-f` often means `--force`), on every command that starts or reads an asynchronous operation.
- Without `--follow`, a start returns as soon as the operation has begun (exit 0, its id in `--json`), and a status command reads the state once.
- A command whose own last step can only run after the operation succeeds may default `--follow` to true. `--no-follow` must still work: the command leaves a detached background process that follows the operation and runs that step, and running the command again finishes the job if that process died. Where no background process can start, as in CI, such a command follows by default or warns about what is left undone.
- With `--follow`, the command follows until a final state: success exits 0, failure exits 1 with the operation's error.
- `--timeout <duration>` applies to every command with `--follow`, and only with it: `--timeout` without `--follow` is `invalid-usage`, exit 2, except on a command that follows by default. Its default is in the flag's help. A timeout is a result, not an error: exit 4, and `--json` prints the latest state with `timedOut: true`. The human output shows the command that continues following on its own line. The remote operation keeps going.
- A command that waits for one answer instead of following an operation, such as a single request, may take `--timeout <duration>` for how long it waits (core's `commerceFlags.requestTimeout`). There it needs no `--follow`, and running out of time is a failure like any request that gets no answer: exit 1.
- A command that follows without these flags, such as a hook, has its own bound. When it reaches it while a background process keeps following, it exits 0; otherwise it exits 4 as a timeout does.
- Ctrl-C during a follow: exit 130, the operation id and the command that continues following on stderr. The operation keeps going.
- Progress goes to stderr and shows that polling is alive. On a terminal outside CI, core redraws the current state on every poll (the operation's steps when the service reports them, with running steps animated between polls), with the local time of the last check and any retry in progress. Without a terminal, in CI, or with `--verbose` or `DEBUG`, where a redraw would move over other lines, it prints each change once, and a heartbeat when nothing changed for a while. `--json` prints only the final document.
- Each read of a poll retries a request that can pass later, such as a network error or a service that is busy or briefly down. The wait between attempts grows up to a limit, and a `Retry-After` from the service replaces it, capped at the same limit. A follow in the foreground gives up on a read after a short budget of failed attempts, and a background process after a longer one; core's follow sets both. A read that runs out of retries, a request that times out, and any other failure stop the follow at once.
- When a background process keeps following, the timeout and interrupt messages say so and name its log file.

## 5. `--dry-run`

- On every command that changes remote state or the CLI's own context, except a start that has its own `preview` command: the preview already shows what the start would do.
- It runs every read and check the real command would (resolve the instance, auth, validate input) and stops before the first change. It only makes calls that change nothing on the service; a call that stores anything, even a plan, is not allowed.
- Exit codes are the same as a real run: 0 when the command would go ahead, 1, 2 or 3 when a check fails. It never asks for confirmation.
- The human output starts with the target as rows: the organization and the instance, the file for a command that changes only local files, or the project folder for one that changes a project's files. Then each change follows as a sentence with the command's own verb, its detail rows, and a note when it can't be undone. When the service did not validate the request, a note says the preview was only checked locally.
- With `--json`, the result is core's preview: `dryRun: true`, the target and the changes, as core's preview type defines them.

## 6. Instance selection and login

- Order: an explicit instance, then the instance the `.aio` of the command's folder selects, then the global selection. Environment variables never take part. Never guess; a stale or inaccessible instance is an error, not a reason to switch.
- Inside the instance topic the instance is a positional. Elsewhere it is `-i, --instance <instance>`, core's `commerceFlags.instance`, which the base command's `requireInstance` resolves through the hook below, failing with `missing-input` when there is none. Context rows name where it came from with core's `INSTANCE_SOURCES`. Either takes the instance's base URL, its tenant id, which the instance plugin looks up, or an alias saved on this computer, nothing else. When the instance was not given, the command prints it as a context line on stderr before the first request.
- The instance plugin owns selection. A command of another plugin resolves its instance by running the instance plugin's oclif hook `commerce:instance:resolve` through the base command's `runHook`, with the instance the user gave, if any, and the folder whose `.aio` to read. The caller decides that folder; the instance plugin never looks for one. The hook answers with the given instance, else the one that `.aio` selects, else the global selection, and says which of the three it used. When it answers with the given or the `.aio` instance, it also returns the global selection, so the caller can say when they differ. It never reads environment variables. It checks that a saved instance belongs to the organization aio is logged in to only when the caller asks it to, and the caller validates the answer as input it doesn't own. `runHook` throws the error the hook threw, and fails with `plugin-missing` when no installed plugin answers. The hook's source in the instance plugin defines its input, its answer and its errors.
- A command of another plugin makes a folder's `.aio` select an instance, or clears it, by running the instance plugin's oclif hook `commerce:instance:bind` the same way, with the folder and the instance's base URL. The hook looks the instance up with aio's login and never starts a login. It writes the entry the global selection holds, and refuses to replace a `.aio` that aio can't parse. `runHook` throws its errors, as it does the resolve hook's, and its source in the instance plugin defines its input, its answer and its errors.
- Only the instance plugin writes the global selection and the aliases. The conventions in its package, `@adobe/aio-cli-plugin-commerce-instance`, say where they live.
- The IMS organization is always the one logged in to the aio CLI. Tokens always come from aio's login through `@adobe/aio-lib-ims`; plugins never implement a login, and send it with the headers core's `readLoginHeaders` reads. The login goes only to Adobe's hosts and to instances saved on this computer: a SaaS instance, or a PaaS instance that is selected, globally or by the folder's `.aio`, or has an alias. A PaaS base URL the user typed that isn't saved may be a typo or someone else's server, so the command fails with exit 2, `instance-not-saved`, before it sends anything, `--dry-run` included, with `aio commerce instance alias <URL> <NAME>` as its next step. A request that carries the user's own `Authorization` header reads no login and skips this check. On a terminal, a missing login starts aio's browser login, as `aio app deploy` does, and what the login prints goes to stderr. Where a prompt can't run (section 3), it never starts: the command fails with exit 1, `not-logged-in`, and `aio login` as its next step. In CI, aio's login library refuses an interactive login, and core reports that as `not-logged-in` too, with a hint about server-to-server credentials.
- CI authenticates with `adobe/aio-apps-action`'s `oauth_sts` step, which puts a server-to-server token in aio's `cli` login context. The action records the token as expiring 30 minutes after it is generated, so docs say to run `oauth_sts` close to the steps that use it.

## 7. Output

- Results go to stdout as plain text: a table, detail rows, a bare id or a body as the service sent it. A table never cuts a cell. On a terminal it has a header and aligned columns, and when it is wider than the terminal, its widest columns narrow, never below their header, a URL or a word up to half the terminal wide, such as an id, and their cells wrap inside them; elsewhere it has no header and tab-separated, unpadded columns. A table with no rows prints nothing, not even its header. A mutation prints a receipt on a terminal and only the new resource's id elsewhere.
- Messages, prompts and progress go to stderr through clack. Messages and errors show clack's symbol. Clack's guide line joins two blocks on its rail: prompts, and once the command asked something or started a follow, its messages, errors and context rows, with the output a failed process printed inside the error. Any other two blocks get one blank line between them, never two and never a guide line: a result on stdout, a follow's tree and its last-checked line, and anything before the first prompt or follow, as in a read or a change of one step. A spinner's line goes when it stops, with the line above it. Nothing else writes to stdout or stderr: no `console.*`, no oclif `this.log` or `this.warn`, no consola. Core's renderers and its follow progress are the only direct writers.
- Slow work before a result, such as service calls that a report waits for, shows a spinner on stderr that names its phase, only where a prompt could run, and clears it before the result. With `--verbose` or `DEBUG`, each phase prints once as a line instead, so the diagnostics don't interleave with the spinner.
- A list inside a message, or inside a check's message, has one item per indented line, with no bullets or tree glyphs.
- A check prints on one line a status glyph in its status's color, its label and what it found. Inside a group, failed checks come first, then warnings, passed and skipped checks, with a blank line between results. A finding or help line wider than the terminal wraps between words and continues under the finding's column. A failed check or a warning adds one line per possible cause (section 2), then one line per command that helps, its advice followed by the command in the command color, or its remediation when no command helps. Checks with a group print under the group's heading. The last line counts each status, failed first, and the checks a command can fix.
- A next step goes to stderr after a blank line, with no guide line above it, as its label and then its command on its own line.
- A next step's label is an order only when the step is required or fixes something, such as `Log in.`, and an optional step reads as an option, such as `To see the details, run`.
- Prose wraps between words at the terminal width, or at a fixed width when the width is unknown. A URL, path, id, command or JSON block is never broken.
- A message, prompt or receipt names an instance by its alias, else its name, followed by its tenant id for SaaS or its base URL for PaaS in parentheses, or by its base URL alone when it has neither, as core's `formatInstance` does.
- In a message, backticks mark a command. A command shows in the command color without its backticks, on its own line or inside a sentence. Without colors, a command inside a sentence keeps its backticks, so it stays set apart, and wrapping never splits it. An id or a version in running text, such as a message, an error, a hint, a check or a line printed on stdout, shows in bold with no color on a color terminal, through core's `emphasize`, and plain elsewhere. A URL stays plain, and a table, detail rows and a `--json` document show both plain. Text a service returned is cleaned of escape, control and bidi characters before it prints.
- Colors come from core's tokens, which users can change in aio's theme file, as core's [README](core/README.md#colors) says. Color never carries meaning alone. A status in a table shows in the color of its role: `success` for a working end state, `info` for a settled state that needs nothing, `progress` for one still changing, `warning` for one that needs the user, `error` for a failure, and `muted` for one that ended or that the command doesn't know. There is no color off a terminal, with `NO_COLOR`, or with `AIO_DISABLE_THEME`; `FORCE_COLOR` forces it. Help stays plain text.
- Diagnostics go through tslog, on stderr, only with `--verbose` or `DEBUG`. Secret values and bearer tokens are masked in every line.
- With `--json`, nothing human prints: no prompts, no messages, no progress. stdout holds only the JSON document; diagnostics stay on stderr.

## 8. Help

- A summary is one plain sentence that says what the command acts on. The description adds what the summary can't, such as defaults and side effects, and states which instance the command uses when none is given.
- Every leaf command has one to three examples covering distinct common jobs, with canonical names, long options and `<UPPER_CASE>` placeholders. A test runs each example through the parser.

## 9. Names

| Noun | Use | Never |
| --- | --- | --- |
| instance | A Commerce instance, in all copy. | tenant (except "tenant id", the SaaS identifier), CCM instance |
| organization | In prose; `Organization` as a label. | Org, IMS org, Console organization |
| type | An instance's `saas` or `paas`. | env |

Verbs: `list` reads many resources, `info` reports every fact about one resource, or facts for support, `status` reads the state of a run, `doctor` runs checks. `create` and `delete` make and destroy a resource; `remove` detaches without destroying. `use` selects a default. A new command picks its verb from this list, or its plugin's docs add one.

Standard flags: `--instance` (short `-i`), `--json`, `--yes` (short `-y`), `--dry-run`, `--follow`, `--timeout`, `--verbose`. Each plugin lists its own flags, short options, nouns and verbs in its docs.
