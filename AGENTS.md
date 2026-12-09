# AGENTS.md

`@adobe/aio-cli-plugin-commerce` extends the Adobe I/O CLI with Commerce use cases under `aio commerce`. Keep its scope broader than instance management: documentation must distinguish the package's purpose from the command families currently implemented.

## Commands

- `pnpm install`: pnpm is the only package manager. Don't add npm, yarn or bun files.
- The root scripts run across the workspace: `pnpm check` (format check, lint and type check of the whole repo, then every package's tests), `pnpm test` and `pnpm build`. `pnpm check` must exit 0 before every commit. Check the exit code, not the test count.
- `pnpm exec vp fmt <files>` formats; `pnpm exec vp test run <path>` in a package runs some of its tests.
- `pnpm build` writes each package's build to its `dist/`. `./plugins/aio-cli-plugin-commerce/bin/dev.js commerce ...` runs the CLI from those builds, with core from its source and the app plugin from `node_modules`.
- `pnpm run pack` writes the tarballs of the public packages to `.local-testing/`. Each plugin's prepack writes its oclif manifest, and its postpack removes it.
- `aio plugins install` can't install the facade's tarball on its own: npm takes the packages it depends on from the registry, so they must be published there first. Never use `aio plugins link`.

## Packages

These packages are published to npm, each with its own version and changelog:

| Folder | Package |
| --- | --- |
| `plugins/aio-cli-plugin-commerce` | `@adobe/aio-cli-plugin-commerce`, the facade users install. It has no commands. It lists the plugins below and the SDK's `@adobe/aio-cli-plugin-commerce-app` and `@adobe/aio-cli-plugin-commerce-api` in `dependencies` and `oclif.plugins`. |
| `plugins/aio-cli-plugin-commerce-instance` | `@adobe/aio-cli-plugin-commerce-instance`, the `aio commerce instance` commands. |
| `plugins/legacy/aio-cli-plugin-commerce-extensibility` | `@adobe/aio-cli-plugin-commerce-extensibility`, the `aio commerce extensibility` commands from 0.9. |
| `core` | `@adobe/aio-cli-lib-commerce`, the code every plugin shares. |

Each command family is an oclif plugin in `plugins/`, next to the facade, or in `plugins/legacy/` for the code from before 1.0, with its own code, tests and dependencies. When aio installs the facade, npm takes each plugin and core from the registry. The workspace root is private and holds only the tooling: the workspace scripts, format, lint, knip and changesets. `scripts/` is a private package whose bins the plugins run when they are packed: prepack writes the plugin's oclif manifest and postpack removes it. Its `plugin-check-packs` bin checks the manifests in the packed tarballs, which release CI runs through `pnpm check:packs`. `tooling/` is a private package with the lint plugins the root `vite.config.ts` loads, and `configs/` holds the shared configuration packages. Private packages use the scope `@aio-cli-plugin-commerce`.

- `core/` holds the base command, the rest of the code behind `CONVENTIONS.md`, and primitives any plugin can use, such as reading and editing a project's files. Domain logic stays in its plugin. Its [README](core/README.md#use-it-in-a-plugin) says how a plugin uses it, and [core/AGENTS.md](core/AGENTS.md) holds the rules for code in core.
- A dependency that more than one package uses takes its range from the catalog in `pnpm-workspace.yaml` (`catalog:`), the legacy package included; any other keeps its range in the one package that uses it. A public package depends on another public package with `workspace:^`, which pnpm publishes as `^<version>`. Private packages are only devDependencies, with `workspace:*`.
- Every `tsconfig.json` extends the shared base in `configs/typescript`. Format and lint run once over the whole repo from the root `vite.config.ts`; a package's own `vite.config.ts` holds only its build and tests.
- `plugins/legacy/` holds code kept as it was, such as the extensibility commands from 0.9. The lint, format and test rules here don't apply to it. Don't extend a legacy package. New code goes into a new package directly in `plugins/` that follows `CONVENTIONS.md` and this repo's lint, format and test setup.
- A command is a folder under `source/commands/` whose `index.ts` is the command, next to the files only that command uses. `source/lib/` holds only code shared by more than one command.

## Changesets

A pull request that affects users needs a changeset that names each public package it changes, as [CONTRIBUTING.md](CONTRIBUTING.md#changesets) describes. Releases follow [MAINTAINING.md](MAINTAINING.md).

## Rules the linter won't catch

- Read `CONVENTIONS.md` before you add or change a command, and follow it for flags, exit codes, errors, `--json`, prompts and output. If it doesn't cover a case, raise the gap instead of inventing a rule. A change to it changes what every `aio commerce` plugin must do.
- A plugin imports only from core, never from another plugin. Plugins talk to each other only through oclif hooks.
- Every import inside a package, in source and tests, goes through a subpath import from its `package.json` `imports` (such as `#lib/*` or `#test/*`), never a relative path.
- Exported symbols get JSDoc. Line comments are only for quirks of external systems (aio, oclif, IMS, CCM) and invariants the code can't show.

## Tests

- Integration tests by default: run the real command and mock only what the plugin doesn't own. That is the network (msw), environment variables (`vi.stubEnv`), aio's config (its `AIO_*` environment variables, or `AIO_CONFIG_FILE` pointing at a temporary file for writes), the file system (a temporary directory) and the clock (fake timers). Don't mock our own modules or the libraries we use.
- Unit tests only for code that needs no mocks at all, such as a parser.
- No tautological tests: no constant checked against itself, no `toBeDefined()` on something just built, no mock that returns what the test told it to, nothing the types already guarantee.
- One test per distinct behavior. Test shared behavior, such as error output and exit codes, once, not again for each command. Extend an existing test before you add a new one.
- Assert behavior, not prose. Check what a caller or a script relies on: the exit code, the error code, the `--json` document, files written, requests sent. Never match a human sentence; rewording a message must not fail a test. When the human output is the behavior, assert the stable fact in it (an id, a path, a code). Test formatting code with literal inputs and outputs of its own.
- Take expected values from literals or the spec, never from a computation that mirrors the code.
- A bug fix gets a new test only when callers or scripts rely on the broken behavior, it isn't already tested where it lives (core included), and a plausible future change could bring it back. Failing without the fix is not enough. No test that only proves a command now calls a shared, tested helper, and none that defends human output layout (a name shown once, a row that no longer prints, whole output compared line by line).
- Fixtures: content big enough to be a file (a real API response, a config, a generated output) lives in the package's `test/fixtures/`. Small content stays inline in the test; write multi-line text as an array of lines joined with `"\n"`.
- Import test helpers from `vite-plus/test`.

## Lint limits (@interfere/landmines)

`vite.config.ts` turns on most `@interfere/landmines` rules and sets their limits. The ones you will hit cap the lines of a file and the files of a directory, ban test doubles and require strict msw handlers. Split a module or fix the test rather than turning a rule off.

Every source file starts with the Adobe Apache 2.0 license header, after the shebang if there is one. `pnpm exec vp lint --fix` adds it to new files with the current year. Keep the year of existing headers.

## Boundaries

- Ask before you add a dependency, change `CONVENTIONS.md`, change the lint rules, or touch release or CI config.
- Never put tokens, IMS credentials or org ids in code, tests or fixtures.

## Writing

Docs, README, help text and error messages use plain language, sentence case headings and no em dashes.

Each rule lives in one file and other files link to it, never restate it: `CONVENTIONS.md` for how commands behave, this file for how the code is written and checked, `CONTRIBUTING.md` and `MAINTAINING.md` for pull requests and releases.
