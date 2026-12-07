# Maintaining

This guide is for maintainers who release the packages of this repository to npm: `@adobe/aio-cli-plugin-commerce`, `@adobe/aio-cli-plugin-commerce-instance`, `@adobe/aio-cli-plugin-commerce-extensibility` and `@adobe/aio-cli-lib-commerce`. Contributors only need to add changesets, as described in [CONTRIBUTING.md](CONTRIBUTING.md#changesets).

## How releases work

Versions, tags and the changelog come from [Changesets](https://changesets.dev). The repository is a pnpm workspace, so Changesets tags each release as `<package name>@<version>`. When a package is released, Changesets also releases the packages that depend on it in this repository, with a patch bump, so the facade moves with its plugins. Each pull request adds a file to `.changeset/` that describes its change and the bump it needs. The [Release workflow](.github/workflows/release.yml) runs on every push to `main` (and to `v<major>` maintenance branches), and can also be started by hand. It does one of three things depending on the branch state:

| Branch state | What the workflow does |
| --- | --- |
| Pending changesets with a bump | Opens or updates the "[CI] Release package" pull request. It bumps `version`, updates `CHANGELOG.md` and deletes the consumed changesets. |
| No pending changesets, and the version in `plugins/aio-cli-plugin-commerce/package.json` isn't on npm | Publishes to npm with provenance, pushes the `@adobe/aio-cli-plugin-commerce@<version>` git tag and creates a GitHub release from the changelog entry. |
| Anything else, including only empty changesets | Nothing. |

## Releasing

1. Merge pull requests with changesets into `main`. After each merge the workflow opens or updates the "[CI] Release package" pull request.
2. Review it. Check the new version and the changelog. If something is wrong, fix the changeset files on `main`; the release pull request updates on that push.
3. Merge it. The push publishes the new version.

The release pull request is opened by GitHub Actions, so other workflows don't run on it. Close and reopen it if you need them to.

If publishing fails, fix the cause and run the workflow on `main` from **Actions > Release > Run workflow** before merging anything else. While the merged version is unpublished, any new changeset on `main` stops the workflow from publishing it: an empty changeset makes it do nothing, and a changeset with a bump opens a new release pull request that would skip the unpublished version.

### First release

`0.9.0` is in `plugins/aio-cli-plugin-commerce/package.json` but has never been published. Merging the pull request that adds the Release workflow runs it on `main`, and that run publishes `0.9.0` directly, with no release pull request. If it fails, fix the cause and run the workflow by hand before merging any pull request that adds a changeset, including an empty one.

`1.0.0` comes with the first `major` changeset.

## Alpha snapshots

To try changes before they are released, run **Actions > Publish Alpha > Run workflow** on a branch with pending changesets. The workflow gives each package with a pending changeset, and each package that depends on one, a snapshot version such as `1.0.0-alpha-20261207120344`. All packages of one run share the timestamp. It builds and packs them, installs the tarballs together with `pnpm smoke`, and publishes them to npm under the `alpha` dist-tag. `latest` doesn't move, and the run commits no version, tag or changelog.

Each package depends on the others' snapshot versions from the same run with a caret range, such as `^1.0.0-alpha-20261207120344`. A caret range on a prerelease also matches later prereleases of the same version, so a facade alpha installed after a newer plugin alpha gets that newer plugin. Install an alpha with `aio plugins install @adobe/aio-cli-plugin-commerce@<version>`, or `@alpha` for the newest one.

The workflow publishes with the same `NPM_TOKEN` and provenance as a release. A run with no pending changeset fails at "Apply snapshot versions".

## Backporting

To ship a fix for an older major version after a newer one is out, keep a maintenance branch for that major. This follows the [Changesets backporting guide](https://changesets.dev/guide/backporting-changes).

We maintain one older major at a time. Its releases use the `previous` npm dist-tag, so `latest` keeps pointing at the newest major. Users install the older line with `aio plugins install @adobe/aio-cli-plugin-commerce@previous`.

### Set up the maintenance branch

Do this once per major, when you need the first backport. For example, for `1.x` after `2.0.0` is out:

1. Create the branch from the last `1.x` tag:

   ```bash
   git checkout -b v1 @adobe/aio-cli-plugin-commerce@1.4.0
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
3. Merging it into `v1` opens the release pull request, which targets `v1`.
4. Merge the release pull request. The push publishes with the `previous` dist-tag.
5. GitHub marks the new release as "Latest". Edit the release of the newest major and set it back to "Latest".

The workflow only runs on `main` and branches named `v<major>`; started by hand on any other branch, it fails. Any branch other than `main` publishes with the `previous` dist-tag.

## Repository setup

- **Settings > Actions > General**: enable "Allow GitHub Actions to create and approve pull requests". The release pull request needs it.
- **`NPM_TOKEN` secret**: used by the Release and Publish Alpha workflows. An npm token that can publish the four packages to the `@adobe` scope without a one-time password. Granular tokens expire after 90 days at most, so ask the npm organization admin to rotate it before it expires.
- **Provenance**: npm links each published version to the workflow run that built it. It needs no npm setup, only the `repository` field in the package's `package.json` and the `id-token: write` permission on the publish job.

### Planned: trusted publishing

npm recommends [trusted publishing](https://docs.npmjs.com/trusted-publishers) over tokens, and 2FA-bypass tokens are being deprecated for publishing. Once the package exists on npm, ask the npm organization admin to add a trusted publisher for this repository and the `release.yml` workflow. Then remove `NODE_AUTH_TOKEN` from the publish step and delete the `NPM_TOKEN` secret.
