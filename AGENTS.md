# AGENTS.md

`@adobe/aio-cli-plugin-commerce` is the facade of the `aio commerce` CLI, an oclif plugin for the Adobe I/O CLI. It owns `aio commerce instance` and pulls in `@adobe/aio-cli-plugin-commerce-app` (repo `adobe/aio-commerce-sdk`) for `aio commerce app`. `CONVENTIONS.md` is the contract both plugins follow.

## Commands

- `pnpm install`: pnpm is the only package manager. Don't add npm, yarn or bun files.
- `pnpm check`: format check, lint, type check and all tests (Vite+). It must exit 0 before every commit. Check the exit code, not the test count.
- `pnpm exec vp fmt <files>` formats; `pnpm exec vp test run <path>` runs some tests.
- `pnpm build` writes the commands to `dist/`. `./bin/dev.js commerce ...` runs the CLI from source.
- `pnpm run local:install` installs both plugins into `aio` from packed tarballs, as a user gets them. Run it again after every change. Never use `aio plugins link`.

## Rules the linter won't catch

- Read `CONVENTIONS.md` before you add or change a command, and follow it for flags, exit codes, errors, `--json`, prompts and output. If it doesn't cover a case, raise the gap instead of inventing a rule. A change to it also changes what the app plugin must do, so update both.
- Neither plugin imports from the other, and there is no shared package. Each plugin applies the conventions in its own code.
- Imports inside the package use the `#source/*` alias.
- Exported symbols get JSDoc. Line comments are only for quirks of external systems (aio, oclif, IMS, CCM) and invariants the code can't show.

## Tests

- Integration tests by default: run the real command and mock only what the plugin doesn't own. That is the network (msw), environment variables (`vi.stubEnv`), aio's config (its `AIO_*` environment variables, or `AIO_CONFIG_FILE` pointing at a temporary file for writes), the file system (a temporary directory) and the clock (fake timers). Don't mock our own modules or the libraries we use.
- Unit tests only for code that needs no mocks at all, such as a parser.
- No tautological tests: no constant checked against itself, no `toBeDefined()` on something just built, no mock that returns what the test told it to, nothing the types already guarantee.
- One test per distinct behavior. Test shared behavior, such as error output and exit codes, once, not again for each command.
- Take expected values from literals or the spec, never from a computation that mirrors the code.
- A new test for a bug must fail without the fix.
- Import test helpers from `vite-plus/test`.

## Lint limits (@interfere/landmines)

`vite.config.ts` turns on most `@interfere/landmines` rules. The ones you will hit: at most 500 lines per file, 6 exports per module and 20 files per directory, no test doubles, and strict msw handlers. Split a module or fix the test rather than turning a rule off.

## Boundaries

- Ask before you add a dependency, change `CONVENTIONS.md`, change the lint rules, or touch release or CI config.
- Ask before you push or open a pull request.
- Commit with normal signed commits. If signing fails, leave the work staged and say so. Never bypass it.
- Never put tokens, IMS credentials or org ids in code, tests or fixtures.

## Writing

Docs, README, help text and error messages use plain language, sentence case headings and no em dashes.
