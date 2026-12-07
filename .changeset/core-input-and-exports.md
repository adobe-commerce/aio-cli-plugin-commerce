---
"@adobe/aio-cli-lib-commerce": minor
---

The main entry point exports `readToken`, for code that runs without a command, such as an oclif hook. `/output` exports `formatCommand`, which joins a command's words into a line a shell runs as is. `this.input.require` takes the values the command found invalid and fails with `invalid-input`, exit 2, on a terminal too, naming each one with the values allowed where they are a list, together with the missing inputs when no prompt can run. `missing-input` and `invalid-input` name a positional as `<name>`, in the message and in the command that adds it. A table cell given as `{ text, token }` shows in that token's color, with the columns still aligned. The `details.service` of a `CommandError` can be copied into the details of a new one.
