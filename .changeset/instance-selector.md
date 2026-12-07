---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

The instance commands take the instance as a positional argument, `aio commerce instance get <instance>`, by its name, tenant id, instance id or base URL. Without the argument, a command names the saved instance it uses on stderr. With neither, and no terminal to pick one in, it fails with `missing-input` naming `<instance>`. `get`, `open` and `delete` refuse a PaaS instance with `paas-unsupported` before any request. A follow that stops names the instance by its id in the command that continues it, so a pending instance can be followed. `list` sorts by name, shows each instance's base URL and which one is selected, and `--json` adds `baseUrl` and `selected` to each instance. `list --instance` is gone.
