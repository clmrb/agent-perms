# Gemini CLI

Research notes on Gemini CLI (the open-source terminal coding agent from Google), for mapping `permissions.toml` to generated harness permission configs. Official repository: https://github.com/google-gemini/gemini-cli — official documentation site (linked from the repository README): https://geminicli.com/docs/.

## Documentation read

All sources are the official repository or the official documentation site (which mirrors `main` of the repository). Current version identified from the repository's releases/tags pages: the latest stable release is **v0.74.1** (marked "Latest" on https://github.com/google-gemini/gemini-cli/releases, released Dec 17, 2026); newer pre-releases exist (`v0.75.0-preview.1`, nightly tags up to `v0.76.0-nightly.20261218.gd2cc59adf`, and `main` is at `0.76.0-nightly`). The three core pages below were fetched at the `v0.74.1` tag and at `v0.76.0-nightly.20261218.gd2cc59adf` and have identical sizes and matching visible content, so the documentation read describes **v0.74.1 (current release) and the current `main` / v0.76.0-nightly line**.

| URL | What it documents | Version |
| --- | --- | --- |
| https://github.com/google-gemini/gemini-cli | Repository README; links https://geminicli.com/docs/ as the documentation site | `main` |
| https://github.com/google-gemini/gemini-cli/releases and https://github.com/google-gemini/gemini-cli/tags | Release/tag list | v0.74.1 latest stable |
| https://geminicli.com/docs/reference/configuration/ (same content as [docs/reference/configuration.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md)) | Settings files, configuration layers, settings reference. Note: the copy retrieved through the web reader was truncated (~32k chars), so only the first part of the settings reference was read (configuration layers, settings file locations, `policyPaths`, `adminPolicyPaths`, `general.defaultApprovalMode`) | main / v0.74.1 |
| https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md | Policy engine: rule schema, decisions, priorities/tiers, policy locations, default policies (read in full) | main / v0.74.1 |
| https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/enterprise.md | Enterprise security patterns: `tools.core`, `tools.exclude`, `mcp.allowed`, `security.disableYoloMode`, settings merging (read in full) | main / v0.74.1 |
| https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/shell.md | `run_shell_command` restrictions: `tools.core`/`tools.exclude` syntax, prefix matching, blocklist precedence (read in full) | main |
| https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/tools.md | List of built-in tool names (`run_shell_command`, `read_file`, `glob`, `write_file`, …) | main |
| https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/file-system.md | File-system tools operate within a `rootDirectory` (read in full) | main |
| https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/cli-reference.md | CLI flags (`--approval-mode`, `--yolo` (deprecated), `--include-directories`, `--sandbox`, `--skip-trust`) (read in full) | main |
| https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/commands.md | Slash commands: `/policies list`, `/permissions trust` | main |
| https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/trusted-folders.md | Folder trust (gates loading of project configuration; disabled by default) | main |
| https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/gemini-ignore.md | `.geminiignore` (restricting file access) | main |
| https://github.com/google-gemini/gemini-cli/blob/main/schemas/settings.schema.json | JSON schema for `settings.json` (retrieved copy truncated) | main |

## Permissions format

Gemini CLI currently has two permission mechanisms: legacy tool allow/deny lists in `settings.json` (the deny part is deprecated) and the **Policy Engine**, TOML rule files that are the recommended approach ([policy-engine.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md), [shell.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/shell.md)).

### Config file paths

Settings (JSON) — from [configuration.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md):

- **User settings**: `~/.gemini/settings.json` — applies to all sessions of the current user.
- **Project (workspace) settings**: `.gemini/settings.json` in the project root — "Project settings override user settings and system defaults."
- **System defaults**: `/etc/gemini-cli/system-defaults.json` (Linux), `C:\ProgramData\gemini-cli\system-defaults.json` (Windows), `/Library/Application Support/GeminiCli/system-defaults.json` (macOS) — lowest precedence base layer.
- **System settings (overrides)**: `/etc/gemini-cli/settings.json` (Linux) etc. — overrides all other settings files.

Policies (TOML) — from [policy-engine.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md):

- **User**: `~/.gemini/policies/*.toml` (any `.toml` filename; all files in the directory are loaded and combined).
- **Workspace (project)**: `$WORKSPACE_ROOT/.gemini/policies/*.toml` — **currently non-functional** ("Defining policies in a workspace's `.gemini/policies` directory will not have any effect", see issue #18186 in the doc).
- **Admin (system-wide)**: `/etc/gemini-cli/policies` (Linux), `/Library/Application Support/GeminiCli/policies` (macOS), `C:\ProgramData\gemini-cli\policies` (Windows), plus supplemental paths via the `adminPolicyPaths` setting or the `--admin-policy` CLI flag.
- Extra policy files/directories can also be added with the `policyPaths` setting ([configuration.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md)).

### Exact keys and structure

`settings.json` (permission-relevant keys, all official):

- `tools.core` — array of strings; an **allowlist for all built-in tools** ("When you set `tools.core` to any value, only the tools explicitly listed will be enabled", [shell.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/shell.md)). Entries are tool names, optionally with a command restriction in the format `run_shell_command(<command>)`, e.g. `"run_shell_command(git)"` or tool names like `"ReadFileTool"`, `"GlobTool"`, `"ShellTool(ls)"` ([enterprise.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/enterprise.md)). Matching is by **command prefix** ("if you allow `git`, you can run `git status` or `git log`"); chained commands (`&&`, `||`, `;`) are split and each part is validated separately — if any part is disallowed, the whole command is blocked ([shell.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/shell.md)).
- `tools.exclude` — array of strings, same `run_shell_command(<command>)` format; a blocklist. **Deprecated**: "Use the Policy Engine for more robust control" ([shell.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/shell.md)); policy-engine.md likewise says the legacy `tools.exclude` setting is deprecated in favor of `deny` rules.
- `mcp.allowed` — array of allowed MCP server names; servers not on the list are not run ([enterprise.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/enterprise.md)). Per-server `includeTools`/`excludeTools` restrict individual MCP tools; "excludeTools takes precedence over includeTools" ([configuration.md](https://geminicli.com/docs/reference/configuration/)).
- `general.defaultApprovalMode` — `"default"`, `"auto_edit"`, or `"plan"`; YOLO mode (auto-approve all) can only be enabled via command line (`--approval-mode=yolo`) ([configuration.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md)). CLI flag `--approval-mode` accepts `default`, `auto_edit`, `yolo`, `plan`; `--yolo`/`-y` is deprecated ([cli-reference.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/cli-reference.md)).
- `security.disableYoloMode` — boolean; prevents users from bypassing the confirmation prompt ([enterprise.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/enterprise.md)).
- `security.folderTrust.enabled` — folder trust, disabled by default; when enabled, project configuration is loaded only after the folder is trusted ([trusted-folders.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/trusted-folders.md)).
- `policyPaths` / `adminPolicyPaths` — additional policy files or directories ([configuration.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md)).
- `context.includeDirectories` — array of additional directories included in the workspace context ([enterprise.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/enterprise.md)).

Policy TOML rule schema (from [policy-engine.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md)) — rules are `[[rule]]` tables with fields:

- `toolName` — tool name or array of names; wildcards supported (`*`, `mcp_server_*`, `mcp_*`).
- `commandPrefix` — a string or array of strings that a shell command must start with (syntactic sugar for `toolName = "run_shell_command"` + an `argsPattern`).
- `commandRegex` — RE2 regular expression matched against the whole shell command (same sugar; cannot be combined with `commandPrefix` in one rule).
- `argsPattern` — RE2 pattern matched against the tool arguments serialized as stable JSON.
- `decision` — `"allow"`, `"deny"`, or `"ask_user"` (`ask_user` is treated as `deny` in non-interactive mode).
- `priority` — 0 to 999; higher wins.
- Optional: `denyMessage`, `modes` (array of approval modes: `default`, `autoEdit`, `plan`, `yolo`), `interactive` (restrict rule to interactive `true` or non-interactive/headless `false`), `allowRedirection`, `allowCommandSubstitution`, `mcpName`, `subagent`, `toolAnnotations`.

### Exact syntax: one allowed and one denied command

Denied shell command (policy TOML, [policy-engine.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md) — the documented syntax; this is the file's Quick start example):

```toml
[[rule]]
toolName = "run_shell_command"
commandPrefix = "rm -rf"
decision = "deny"
priority = 100
```

Allowed shell command (policy TOML) — same schema with `decision = "allow"`; the docs' allow example targets an MCP tool but the schema is identical for shell rules:

```toml
[[rule]]
mcpName = "my-jira-server"
toolName = "search"
decision = "allow"
priority = 200
```

The same two operations in legacy `settings.json` syntax ([shell.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/shell.md)): allow `"tools": {"core": ["run_shell_command(git)"]}`; deny `"tools": {"exclude": ["run_shell_command(rm)"]}` (deprecated).

### How project and user layers combine

- **settings.json**: precedence order (lower overridden by higher): defaults < system defaults < user < project < system overrides < environment variables < command-line arguments ([configuration.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md)). So **project overrides user**, and system overrides override everything file-based. Arrays (`context.includeDirectories`) and objects (`mcpServers`) are **merged rather than replaced**: `includeDirectories` arrays are concatenated in the order system defaults → user → workspace → system overrides, and `mcpServers` are merged by server name with the highest-precedence definition winning ([enterprise.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/enterprise.md)). With folder trust enabled, project settings are only loaded after the folder is trusted ([trusted-folders.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/trusted-folders.md)).
- **Policies**: all `.toml` files in a policy directory are loaded and combined; policy tiers are Admin > User > Workspace (currently disabled) > Extension > Default. Within a tier, a rule's TOML `priority` (0–999) breaks ties via `final_priority = tier_base + (toml_priority / 1000)`, so **an Admin policy always overrides a User policy**, and within one tier a higher-priority rule wins ([policy-engine.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md)). (Note: that page's tier table numbers the bases 1–5 with Admin = 5, while its own worked examples use Admin = 4 — the ordering itself is consistent throughout the page.)

### What wins between allow and deny

- **Policy engine**: there is no fixed "deny beats allow" or "allow beats deny" rule. The engine evaluates all active rules starting from the highest priority, and "the first rule that matches determines the outcome" ([policy-engine.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md)). A `deny` on a higher-priority (or higher-tier) rule beats an `allow` on a lower one, and vice versa; the administrator controls this with `priority` and tiers. Additionally, a global `deny` rule (without `argsPattern`) excludes the tool "completely from the model's memory".
- **Legacy settings**: the denylist wins — "The `tools.exclude` list is always checked first. If a command matches a blocked prefix, it will be denied, even if it also matches an allowed prefix in `tools.core`" ([shell.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/shell.md)). The same deny-over-allow precedence holds for MCP server `excludeTools` vs `includeTools` ([configuration.md](https://geminicli.com/docs/reference/configuration/)).
- In `yolo` approval mode "a high-priority rule allows all tools" by default, unless YOLO is disabled via `security.disableYoloMode` ([policy-engine.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md), [enterprise.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/enterprise.md)).

## Verified example

From the "Quick start" section of the official policy engine documentation — https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md (also rendered at https://geminicli.com/docs/reference/policy-engine/), copied verbatim:

```toml
[[rule]]
toolName = "run_shell_command"
commandPrefix = "rm -rf"
decision = "deny"
priority = 100
```

("Run a command that triggers the policy (for example, ask Gemini CLI to `rm -rf /`). The tool will now be blocked automatically.")

And from the official shell tool documentation — https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/shell.md, copied verbatim ("Allow only specific command prefixes"):

```json
{
  "tools": {
    "core": ["run_shell_command(git)", "run_shell_command(npm)"]
  }
}
```

## Validation without a model

A dedicated CLI command to validate or print the effective `settings.json` / policy configuration without running a model is **not documented** in the sources read. The documented partial mechanisms are:

- **JSON schema for `settings.json`**: "JSON-aware editors can use autocomplete and validation by pointing to the generated schema at `schemas/settings.schema.json` in this repository" (hosted at https://raw.githubusercontent.com/google-gemini/gemini-cli/main/schemas/settings.schema.json) — [configuration.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md). This is editor-side validation, not a CLI command.
- **Startup error reporting for policies**: "If a pattern doesn't compile or exceeds the size limit, Gemini CLI skips that rule and reports the error when it starts" — [policy-engine.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md). This requires starting the CLI.
- **`/policies list` slash command**: "List all active policies grouped by mode" — [commands.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/commands.md). This runs inside an interactive Gemini CLI session, not as a standalone check.

## Not expressible from permissions.toml

(a) **Command-prefix allow/deny lists** (`[bash]` allow / deny): **natively expressible.** The policy engine's `commandPrefix` field is a command-prefix matcher ("Matches if the `command` argument starts with the given string"), usable in both `allow` and `deny` rules with explicit priorities ([policy-engine.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md)). The legacy `tools.core` / `tools.exclude` settings also use prefix matching with `run_shell_command(<command>)` entries ([shell.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/shell.md)). Caveats when mapping: `tools.core` is an allowlist for *all* built-in tools, not just shell commands, so generating it from a bash-only allow list requires enumerating every other permitted tool; both mechanisms split chained commands (`&&`, `||`, `;`) and validate each part.

(b) **Extra deny list for unattended sessions** (`[autonomous]` deny): **no native equivalent; maps only approximately.** The docs do not define an "unattended interactive session" concept. The closest documented mechanisms are: policy rules with `interactive = false`, which apply only in non-interactive (headless) runs ([policy-engine.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/policy-engine.md)); policy rules restricted to specific `modes` (e.g. `"yolo"`) so extra denies can be attached to auto-approve mode; the fact that `ask_user` decisions degrade to `deny` in non-interactive mode; and `security.disableYoloMode` to forbid auto-approval entirely ([enterprise.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/enterprise.md)). A deny list that applies only when a *human stops watching an otherwise interactive session* is not expressible.

(c) **Read-path grants** (`[read]` tools + paths): **not natively expressible as a read permission.** All file-system tools "operate within a `rootDirectory` (the current working directory or workspace root) for security" ([file-system.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/tools/file-system.md)). The documented way to give the read tools access to folders outside the working tree is to add those directories to the workspace itself: the `context.includeDirectories` setting, the `--include-directories` CLI flag, or the `/directory add` slash command ([enterprise.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/enterprise.md), [cli-reference.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/cli/cli-reference.md), [commands.md](https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/commands.md)). This is only an approximate mapping: it grants the directory to the whole workspace (all tools, reads and writes), not read-only access to specific paths for the built-in read tool. The docs do not document any policy rule or setting that extends the file-access scope of `read_file`/`glob`/`grep_search` to additional paths.
