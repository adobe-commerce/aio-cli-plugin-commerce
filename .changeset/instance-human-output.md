---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

`list --state` takes states as lowercase words, such as `ready` or `in-progress`, several at once separated by commas. Only flags take these words. Tables, detail rows and `--json` show products and states as Commerce Cloud Manager sends them. `ls` still works but is no longer listed.

`delete` on a terminal shows the instance, its base URL, product, organization and how it was chosen, and asks you to type its name. After deleting the saved instance it warns and names the command that selects another one. `use` shows the instance it replaced, and selecting the selected instance again changes nothing; its `--json` result is `{ outcome, instance, previous }`, with `outcome` `selected` or `unchanged`. `where` shows no REST or GraphQL URL, drops `endpoints` and `endpointsVerified` from `--json`, and warns when no organization or instance is selected or the instance belongs to another organization. `list`, `get`, `create`, `delete`, `use` and `metadata` name the command to run next on stderr, after a blank line. On a terminal that shows hyperlinks, the URLs in `list`, `info`, `where`, `delete` and the receipts of `create`, `use` and `alias` are links.

`open` opens the Admin in the browser on a terminal and prints its URL, a link on a terminal that shows hyperlinks. `--json` and `--no-open` are gone; a script gets the URL from `info --json`. An instance that isn't ready names the command that follows it.

Commerce Cloud Manager errors are named by class: `ccm-unauthorized`, `ccm-forbidden`, `ccm-not-found`, `ccm-unavailable` and `ccm-rejected` replace `ccm-<status>`. The HTTP status moves to `details.status`, and `details.body` is gone. The service's own message shows as a row under the headline and stays in `details.service.message`. It comes from a JSON error body or a `text/plain` body; any other body gives none.

`create` reports every invalid region or data pack in one `invalid-create-input` error, with the values each allows in `details.invalid`, and shows the answers you gave on a terminal before it submits. `doctor` names the instance it checks on stderr, then prints each check on one line with a status glyph, its label (`GraphQL`, `API`, `Admin`) and what it found: how fast a passing probe answered, or why a check failed, such as the HTTP status or a timeout, with the fix on the next line. Each check's `--json` adds its `label` and, for a probe that ran, its `durationMs`. The `assets` check is gone. Every command has a summary and examples in its help.
