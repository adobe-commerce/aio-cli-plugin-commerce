---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

`delete` without a terminal needs the instance as an argument, even with `--yes`, and never deletes the saved instance. `create` and `delete` return one `outcome` in `--json`: `created` or `deleted` once the operation ended, `accepted` before, in place of `accepted` and `completed`; `get --follow` drops `completed`. The `delete` result shows the instance as Commerce Cloud Manager reports it after the deletion.
