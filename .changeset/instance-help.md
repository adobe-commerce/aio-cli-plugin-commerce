---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

`--product` takes `accs` for Adobe Commerce as a Cloud Service and `aco` for Adobe Commerce Optimizer, in place of `saas` and `optimizer`, on `create` and `list`, and tables show the same words. `list --state` lists its states in the help and refuses an unknown one with `invalid-input`. `doctor --checks` takes `graphql`, `rest` and `admin` as options, so an unknown check fails with `invalid-usage`; `invalid-checks` is gone. The help of `create`, `doctor` and `open` is plainer, every flag description ends with a period, and long examples wrap.
