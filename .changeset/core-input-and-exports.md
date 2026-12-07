---
"@adobe/aio-cli-lib-commerce": minor
---

The main entry point exports `readToken`, for code that runs without a command, such as an oclif hook. `/output` exports `formatCommand`, which joins a command's words into a line a shell runs as is. A table cell given as `{ text, token }` shows in that token's color, with the columns still aligned. The `details.service` of a `CommandError` can be copied into the details of a new one.
