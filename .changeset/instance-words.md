---
"@adobe/aio-cli-plugin-commerce-instance": minor
---

`aio commerce instance create` takes the region, cloud provider and data pack as short lowercase words, such as `--region na` and `--data-pack adobe-store`, and offers the same words at its prompts and in the values an `invalid-create-input` error allows. Every flag and `list` filter that takes a word matches it in any case, such as `--region NA` or `--product ACCS`. `list --state`, `create --region` and `create --data-pack` also take a value as the output shows it, such as `IN_PROGRESS` or `ADOBE_STORE`. Output shows these values as Commerce Cloud Manager sends them.
