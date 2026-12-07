---
"@adobe/aio-cli-plugin-commerce-instance": patch
---

Without a terminal, a command that needs an instance fails with `missing-input` naming `<instance>`, and the command it suggests passes the instance as the argument. The hidden `--instance` flag is gone.
