# Contributing

Thanks for choosing to contribute!

The following are a set of guidelines to follow when contributing to this project.

## Commerce workflows

Contributions can add or improve Commerce use cases across the `aio commerce` namespace. Instance management is one command family, not the boundary of this project. Follow the [shared CLI conventions](docs/codebase/conventions.md) when developing any command family.

## Code Of Conduct

This project adheres to the Adobe [code of conduct](CODE_OF_CONDUCT.md). By participating, you are expected to uphold this code. Please report unacceptable behavior to [Grp-opensourceoffice@adobe.com](mailto:Grp-opensourceoffice@adobe.com).

## Contributor License Agreement

All third-party contributions to this project must be accompanied by a signed contributor license agreement. This gives Adobe permission to redistribute your contributions as part of the project. [Sign our CLA](http://opensource.adobe.com/cla.html). You only need to submit an Adobe CLA one time, so if you have submitted one previously, you are good to go!

## Code Reviews

All submissions should come in the form of pull requests and need to be reviewed by project committers. Read [GitHub's pull request documentation](https://help.github.com/articles/about-pull-requests/) for more information on sending pull requests.

Lastly, please follow the [pull request template](.github/PULL_REQUEST_TEMPLATE.md) when submitting a pull request!

## Changesets

This project uses [Changesets](https://changesets.dev) to version the package and write the changelog. Every pull request needs a changeset:

- If your change affects users of the plugin (commands, flags, output, behavior or shipped dependencies), run `pnpm changeset`, pick the bump (`patch`, `minor` or `major`) and describe the change for the changelog.
- If it doesn't (CI, docs, tests, tooling or internal refactors), add an empty changeset with `pnpm changeset --empty`.

Commit the generated file in `.changeset/` with your pull request. A bot comments on each pull request with its changeset status. Don't edit `CHANGELOG.md` or the `version` in `package.json` by hand.

Releases are handled by maintainers. See [MAINTAINING.md](MAINTAINING.md).
