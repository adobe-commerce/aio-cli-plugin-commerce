---
"@adobe/aio-cli-plugin-commerce-instance": patch
---

With `--verbose`, the instance commands show each step they take, their inputs, where the organization, the login and the instance came from, the alias and its organization, the URLs `info` builds, the cloud provider `create` picks, and every Commerce Cloud Manager request with its status and duration. The `commerce:instance:resolve` and `commerce:instance:bind` hooks write the same diagnostics on stderr when `DEBUG` is set.
