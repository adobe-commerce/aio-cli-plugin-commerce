# Storefront

Reference for the `aio commerce storefront` command family. These commands scaffold and run an Adobe Commerce storefront on Edge Delivery Services (EDS). They keep the behavior they had as `aio commerce init` and `aio commerce dev`, and do not follow `docs/codebase/conventions.md` (no `--json`, no `--dry-run`, their own prompts and exit codes).

## Prerequisites

- Node 22 or later and the aio CLI.
- The [gh CLI](https://cli.github.com/), installed and authenticated (`gh auth login`). The GitHub account needs write access to create repositories and permission to install GitHub Apps on them.
- For API Mesh provisioning only: developer access in Adobe Developer Console, the `@adobe/aio-cli-plugin-api-mesh` plugin, and an aio login with a selected organization (`aio config set cli.env prod`, then `aio console org select`).

## Commands

| Command | Purpose and flags |
| --- | --- |
| `storefront init` | Deprecated. Scaffold a storefront from a template repository. Use the [Site Creator Tool](https://da.live/app/adobe-commerce/storefront-tools/tools/site-creator/site-creator) instead. `--datasource` / `-d` (Commerce GraphQL endpoint), `--repo` / `-r` (GitHub repository as `user/name`), `--template` / `-t` (template repository), `--skipGit`, `--skipMesh`. |
| `storefront dev` | Clone the storefront repository saved by `init`, install its dependencies and start the local development server. Takes no flags. |

Prefix commands above with `aio commerce`. Use `--help` for complete flag usage.

```sh
aio commerce storefront init --template hlxsites/aem-boilerplate-commerce --skipMesh --repo my-git-user/my-site
aio commerce storefront dev
```

`init` stores its answers under `commerce.*` in the aio configuration, and `dev` reads them. A template needs to be a GitHub template repository whose site produces a `full-index.json`.

## Troubleshooting

- The full project URL cannot exceed 63 characters and cannot contain `_`, because of AEM subdomain limits. Use a short name with hyphens.
- Mesh provisioning fails when the chosen workspace already has a mesh. Use an empty workspace, or delete the unused mesh first.
- An invalid aio session needs `aio logout` and `aio login`. Check that `cli.env` is the environment you expect (`stage` or `prod`).
- If you are signed in to experience.adobe.com with another organization, `aio login` reuses that session. Sign out there first, then log in again.
- A 404 on the storefront URL (`https://{branch}--{site}--{org}.aem.live`) usually means a typo in the URL, or the AEM Code Sync Bot is not installed on the repository. Install it on that repository, not on "all repositories".
- `AIO_LOG_LEVEL=debug aio commerce storefront init` prints the full error output.
