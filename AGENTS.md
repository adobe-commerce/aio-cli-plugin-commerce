# AGENTS.md

`@adobe/aio-cli-plugin-commerce` extends the Adobe I/O CLI with Commerce use cases under `aio commerce`.

## Commands

- `npm install --legacy-peer-deps` installs dependencies. The legacy eslint config has conflicting peer dependencies.
- `npm test` runs the tests, then lint.

## Changesets

From now on, every pull request needs a changeset in `.changeset/`:

- A user-facing change (commands, flags, output, behavior or shipped dependencies) needs `npx changeset` with the right bump: `patch` for fixes, `minor` for new features, `major` for breaking changes.
- A change with no user-facing effect (CI, docs, tests, tooling or internal refactors) needs an empty changeset: `npx changeset --empty`.

Never edit `CHANGELOG.md` or the `version` in `package.json` by hand. Releases follow [MAINTAINING.md](MAINTAINING.md).

## Boundaries

- Ask before you add a dependency or touch release or CI config.
- Never put tokens, IMS credentials or org ids in code, tests or fixtures.
