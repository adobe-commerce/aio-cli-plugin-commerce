---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

The instance commands show regions, environments, cloud providers, data packs, products and states as short lowercase words, such as `na`, `sandbox`, `aws`, `adobe-store`, `accs` and `in-progress`, in human output and in `--json` alike, so a value read from `--json` can be passed back to a flag. `aio commerce instance create --region` and `--data-pack` take them the same way, such as `--region na`. In `--json`, `list`, `create` and `delete` give an instance's environment as `environment`.
