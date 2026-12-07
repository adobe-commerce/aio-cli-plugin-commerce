---
"@adobe/aio-cli-lib-commerce": major
---

Add the core package that every `aio commerce` plugin builds on, with three entry points. `@adobe/aio-cli-lib-commerce` has the base command, `CommandError` and the shared flags. The base command prints results on stdout and messages on stderr, renders the error output and exit codes, confirms destructive steps, prints `--dry-run` previews, follows asynchronous operations and reads the token from aio's login. `@adobe/aio-cli-lib-commerce/output` has the output types, and `@adobe/aio-cli-lib-commerce/project` has primitives that read and edit an app project's files. Output colors can be changed under `commerce` in aio's `theme.json`. The package also holds the CLI conventions in `CONVENTIONS.md`.
