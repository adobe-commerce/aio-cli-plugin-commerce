---
"@adobe/aio-cli-plugin-commerce-instance": patch
---

`create`, `delete` and `get` with `--follow` retry a failing read of the instance for about 30 seconds, instead of three times in a row.
