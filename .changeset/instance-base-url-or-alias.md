---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

`<instance>` and the selector of the `commerce:instance:resolve` hook take a base URL or an alias saved on this computer, and nothing else. A name, tenant id or instance id fails with `invalid-instance`, exit 2, before any request, and `ambiguous-instance` is gone. A next step, or a follow that stops, names the instance by its base URL, and points to `list` while the instance has none yet.
