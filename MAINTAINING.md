# Maintaining

This guide is for maintainers who release `@adobe/aio-cli-plugin-commerce` to npm. Contributors only need to add changesets, as described in [CONTRIBUTING.md](CONTRIBUTING.md#changesets).

## How releases work

Versions and the changelog come from [Changesets](https://changesets.dev). Each pull request adds a file to `.changeset/` that describes its change and the bump it needs. The [Release workflow](.github/workflows/release.yml) runs only when a maintainer starts it, and does one of three things depending on the branch state:

| Branch state                                                 | What the workflow does                                                                                                                                  |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pending changesets with a bump                               | Opens or updates the "[CI] Release package" pull request. It bumps `version`, updates `CHANGELOG.md` and deletes the consumed changesets. |
| No pending changesets, and the version in `package.json` isn't on npm | Publishes to npm with provenance, pushes the `v<version>` git tag and creates a GitHub release from the changelog entry.                                 |
| Anything else, including only empty changesets               | Nothing.                                                                                                                                                |

## Releasing

1. Go to **Actions > Release > Run workflow** and run it on `main`.
2. Review the "[CI] Release package" pull request. Check the new version and the changelog. Edit the changeset files on `main` and run the workflow again if something is wrong.
3. Merge the pull request.
4. Run the workflow on `main` again. It publishes the new version.

The release pull request is opened by GitHub Actions, so other workflows don't run on it. Close and reopen it if you need them to.

### First release

`0.9.0` is in `package.json` but has never been published. The first run on `main` publishes it directly, with no release pull request. Run it before merging any pull request that adds a changeset, including an empty one, because pending changesets stop the workflow from publishing.

`1.0.0` comes with the first `major` changeset.

## Backporting

To ship a fix for an older major version after a newer one is out, keep a maintenance branch for that major. This follows the [Changesets backporting guide](https://changesets.dev/guide/backporting-changes).

We maintain one older major at a time. Its releases use the `previous` npm dist-tag, so `latest` keeps pointing at the newest major. Users install the older line with `aio plugins install @adobe/aio-cli-plugin-commerce@previous`.

### Set up the maintenance branch

Do this once per major, when you need the first backport. For example, for `1.x` after `2.0.0` is out:

1. Create the branch from the last `1.x` tag:

   ```bash
   git checkout -b v1 v1.4.0
   ```

2. In `.changeset/config.json`, set `"baseBranch": "v1"`.
3. Commit the change and push the branch:

   ```bash
   git commit -am "ci: set up v1 maintenance branch"
   git push -u origin v1
   ```

### Release a backport

1. Merge the fix into `main` first, with its changeset.
2. Open a pull request against `v1` that cherry-picks the fix (`git cherry-pick -x <sha>`). Include a changeset for `v1`, usually a `patch`.
3. Run the Release workflow on `v1`. The release pull request targets `v1`.
4. Merge it and run the workflow on `v1` again. It publishes with the `previous` dist-tag.
5. GitHub marks the new release as "Latest". Edit the release of the newest major and set it back to "Latest".

The workflow only accepts `main` and branches named `v<major>`. Any branch other than `main` publishes with the `previous` dist-tag.

## Repository setup

- **Settings > Actions > General**: enable "Allow GitHub Actions to create and approve pull requests". The release pull request needs it.
- **`NPM_TOKEN` secret**: an npm token that can publish to the `@adobe` scope without a one-time password. Granular tokens expire after 90 days at most, so ask the npm organization admin to rotate it before it expires.
- **Provenance**: npm links each published version to the workflow run that built it. It needs no npm setup, only the `repository` field in `package.json` and the `id-token: write` permission on the publish job.

### Planned: trusted publishing

npm recommends [trusted publishing](https://docs.npmjs.com/trusted-publishers) over tokens, and 2FA-bypass tokens are being deprecated for publishing. Once the package exists on npm, ask the npm organization admin to add a trusted publisher for this repository and the `release.yml` workflow. Then remove `NODE_AUTH_TOKEN` from the publish step and delete the `NPM_TOKEN` secret.
