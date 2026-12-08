---
"@adobe/aio-cli-lib-commerce": minor
---

`--verbose` shows more. The base command logs the parsed arguments and flags, and whether prompts can run. A follow logs when it starts, each change of state and why it stopped. `getPackageManager` logs the package manager it picked and each command it runs, with its folder, exit code and duration, and `spawnDetached` logs the process it starts, when given the command's `diagnostics`. `readToken` logs when it opens aio's browser login.

The main entry point exports `createRequestHooks`, ky hooks that log each request with its method, URL, status, duration and `x-request-id`, the body of an error response, and each retry with its reason and wait. It also exports `createDiagnostics`, for code that runs without a command, such as an oclif hook. Diagnostics print one line per record on a terminal.
