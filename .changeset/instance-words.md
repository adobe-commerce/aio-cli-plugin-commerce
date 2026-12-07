---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

The instance commands show regions, environments, cloud providers, products and states as short lowercase words, such as `na`, `sandbox`, `aws`, `accs` and `in-progress`, in human output and in `--json` alike, so a value read from `--json` can be passed back to a flag. `aio commerce instance create --region` takes the region the same way, such as `--region na`.
