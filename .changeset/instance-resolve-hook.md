---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

Add the `commerce:instance:resolve` hook, which other plugins run to learn the instance a command acts on: the base URL the user gave, else the instance bound in the `.aio` of the folder the caller names, else the global selection. The `AIO_*` variables never take part. A saved SaaS instance comes with its region and environment as Commerce Cloud Manager records them; an instance the user gave has none. The instance commands resolve the same way, with the current folder's `.aio`, and `where --json` says where the instance came from in `source`.
