# Extensibility

Reference for the `aio commerce extensibility` command family. These commands set up a Commerce Extensibility project and the tools a coding agent uses in it. They keep their earlier behavior and do not follow the [CLI conventions](../../packages/common/CONVENTIONS.md) (no `--json`, no `--dry-run`, their own prompts and exit codes).

## Commands

| Command | Purpose and flags |
| --- | --- |
| `extensibility app-setup` | Clone a starter kit, configure the aio Console, install dependencies and run `tools-setup`. `--starter-kit` / `-s`, `--project-name` / `-n`, `--agent` / `-a`, `--package-manager` / `-p`, `--tools-version` / `-v`, `--force` / `-f`, `--instance` / `-i`, `--instance-name` / `-I`, `--event-prefix` / `-e`. |
| `extensibility tools-setup` | Install the Commerce Extensibility tools, MCP configuration and agent skills for one coding agent into the current project. `--tools-version` / `-v`, `--starter-kit` / `-s`, `--agent` / `-a`, `--package-manager` / `-p`, `--force` / `-f`. |

Prefix commands above with `aio commerce`. Use `--help` for complete flag usage. Every flag is optional. `tools-setup` prompts for what you omit, and runs without prompts when you pass all of them, which suits CI. `app-setup` always asks to select or confirm a Console organization, project and workspace, so no combination of flags skips its prompts.

## app-setup

Starter kits are `integration-starter-kit`, `checkout-shipping-method`, `checkout-payment-method`, `checkout-totals-collector`, `checkout-tax-integration` and `aem-boilerplate-commerce`.

```sh
aio commerce extensibility app-setup -s checkout-shipping-method -n shipping-method-app -a Cursor -p npm
```

The command runs these steps:

1. Check that you are logged in through `aio auth login`.
2. Ask for the starter kit, the project name and the coding agent.
3. Clone the starter kit and install dependencies.
4. For Integration and Checkout kits, select the Console organization, project and workspace, create OAuth server-to-server credentials, subscribe the workspace to the required services (ACCS REST API, I/O Management API, I/O Events, Adobe I/O Events for Adobe Commerce), download the workspace configuration and connect the app to the remote workspace.
5. Run `tools-setup`.

Checkout kits are checked out from subfolders of the checkout starter kit repository, and the project directory has no `.git` directory. Integration Starter Kit and AEM Boilerplate Commerce projects keep the `.git` directory of the full clone. Neither Integration nor Checkout kits create or update `.env`, because app-management handles their configuration. `--event-prefix` is unused by every kit, and Integration and Checkout kits print a warning when it is set.

### Commerce instance for AEM Boilerplate Commerce

The command needs a Commerce GraphQL endpoint URL.

| Method | Flag | Behavior |
| --- | --- | --- |
| Direct URL | `--instance` | Uses the URL without an API lookup. |
| By name | `--instance-name` | Matches an available instance name, ignoring case. With no match, it lists the available instances and asks you to pick one. |
| Interactive | neither flag | Fetches the available instances and asks you to pick one. |

`--instance` and `--instance-name` cannot be combined. Integration and Checkout kits ignore both, because the app-management UI associates their Commerce instance.

## tools-setup

Run it from the project directory. It does this:

1. Asks for the starter kit and the coding agent.
2. Installs `@adobe-commerce/commerce-extensibility-tools` as a dev dependency. `--tools-version` accepts a semver version or range, or an npm tag, and defaults to `latest`.
3. Writes the MCP configuration for the agent.
4. Copies `AGENTS.md` to the project root.
5. Copies the skill folders to the agent's skills directory, and the starter kit's `examples` and `references` folders beside it.

Restart the coding agent afterwards to load the new MCP tools and skills.

```sh
aio commerce extensibility tools-setup --starter-kit integration-starter-kit --agent Cursor --package-manager npm --force
```

`--force` overwrites an existing MCP configuration without asking. Without `--package-manager`, the command picks `yarn` when only `yarn.lock` exists, `npm` when only `package-lock.json` exists, and asks when both or neither exist.

### Supported agents

| Agent | Skills path | MCP configuration |
| --- | --- | --- |
| Cursor | `.cursor/skills/` | `.cursor/mcp.json` |
| Claude Code | `.claude/skills/` | `.mcp.json` |
| GitHub Copilot | `.github/skills/` | `.vscode/mcp.json` |
| Windsurf | `.windsurf/skills/` | `~/.codeium/windsurf/mcp_config.json` (global) |
| Gemini CLI | `.gemini/skills/` | `.gemini/settings.json` |
| OpenAI Codex | `.agents/skills/` | `.codex/config.toml` |
| Cline | `.cline/skills/` | VS Code extension storage (global) |
| Kilo Code | `.kilocode/skills/` | `.kilocode/mcp.json` |
| Antigravity | `.agent/skills/` | `.agent/mcp_config.json` |
| Other | `./skills/` | Manual setup |
