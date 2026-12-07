---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

`aio commerce instance create` takes `--cloud-provider aws|azure`. Without it, create takes the only cloud provider the region offers, else `aws`. A cloud provider the region doesn't offer for the product and environment fails with `invalid-create-input`, with the ones it offers. On a terminal, when create asks for other inputs and the region offers more than one cloud provider, it asks which one too, starting on `aws`, marked as the default.
