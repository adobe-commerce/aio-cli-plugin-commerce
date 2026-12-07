---
"@adobe/aio-cli-lib-commerce": minor
---

`/project` exports `getPackageManager` in place of `detectPackageManager`, with no `stopAt` option. Besides `install` and `add`, the package manager it returns runs a binary the project has installed with `exec`, and the binary of a package that isn't installed with `execRemote`. Both fail with `command-failed`. `command` returns the words of a command line to print, for each of these and for running a package.json script, and replaces `runScriptCommand`. The commands it prints are the ones the package manager runs.
