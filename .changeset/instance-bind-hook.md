---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

Add the `commerce:instance:bind` hook, which other plugins run to bind an instance to the `.aio` of a folder they name, with the entry `aio commerce instance use` saves globally, or to clear that binding. It refuses to replace a `.aio` that aio can't parse.
