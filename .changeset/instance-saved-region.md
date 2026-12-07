---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

`aio commerce instance use` and the `commerce:instance:bind` hook save a SaaS instance's region and environment from its Commerce Cloud Manager record, such as `na` and `production`, instead of reading them from the host, so the bind hook looks the instance up with aio's login. The `commerce:instance:resolve` hook returns them for a saved instance only. `where` shows no REST or GraphQL URL, and its `--json` has no `endpoints`, since it can't know them without connecting.
