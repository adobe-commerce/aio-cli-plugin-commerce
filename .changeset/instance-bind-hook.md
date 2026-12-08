---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

Add the `commerce:instance:bind` hook, which other plugins run to bind an instance to the `.aio` of a folder they name, with the entry `aio commerce instance use` saves globally, or to clear that binding. The entry holds a SaaS instance's region and environment as Commerce Cloud Manager records them, so the hook looks the instance up with aio's login and never starts a login. It refuses to replace a `.aio` that aio can't parse.
