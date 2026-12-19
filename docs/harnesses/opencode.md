# OpenCode

Research notes on OpenCode (the open-source terminal coding agent by SST and the community), for mapping `permissions.toml` to generated harness permission configs. Official repository: https://github.com/sst/opencode — the `sst/opencode` URL now redirects to https://github.com/anomalyco/opencode ("The open source coding agent"), which is the current canonical location of the same project. Official documentation site (linked from the repository README at https://raw.githubusercontent.com/sst/opencode/dev/README.md): https://opencode.ai — verified.

## Documentation read

All sources are the official documentation site (opencode.ai) or the official GitHub repository. The latest release on https://github.com/sst/opencode/releases/latest is **v2.6.4** (marked "Latest", released 18 Dec 2026). The documentation pages on opencode.ai are undated online pages; they document the current **V2** permission format (the permissions guide carries a warning: "V1 uses different field and action names. In V2, use `permissions`, `shell`, and `subagent` instead of `permission`, `bash`, and `task`", https://opencode.ai/docs/permissions/), and the repository carries a `specs/v2` directory (visible at https://github.com/sst/opencode). The documentation read therefore describes the **v2.x line, current as of release v2.6.4**.

| URL | What it documents | Version |
| --- | --- | --- |
| https://opencode.ai/docs/permissions/ | Permission rules (`permissions` array), rule fields, wildcard matching, action list, external directories, shell scanner, default base policy, agent rules, approvals, policy hard-denies (read in full) | current / v2.x |
| https://opencode.ai/docs/config/ | Config format (`opencode.jsonc`, JSON/JSONC), config file locations and precedence (global, project, system/managed), `$schema` validation, the `permissions` and `policies` keys, variable substitution (read in full) | current / v2.x |
| https://opencode.ai/docs/policies/ | `policies` statements (`provider.use`, `tool.use`, …), statement fields, wildcard matching, ordering, hard-deny semantics and precedence (read in full) | current / v2.x |
| https://opencode.ai/docs/cli/commands/ | CLI command reference including the `opencode debug` tools (`opencode debug config`, `opencode debug paths`, …) (read in full) | current / v2.x |
| https://opencode.ai/docs/cli/ | CLI intro (`opencode`, `opencode run`, `opencode mini`, background service, `opencode debug paths`) (read in full) | current / v2.x |
| https://github.com/sst/opencode | Repository page (redirects to anomalyco/opencode, "The open source coding agent."); shows `specs/v2` directory | `dev` / v2.x |
| https://github.com/sst/opencode/releases/latest | Latest release page: **v2.6.4**, released 18 Dec 2026 | v2.6.4 |
| https://raw.githubusercontent.com/sst/opencode/dev/README.md | Repository README; links https://opencode.ai as the project site | `dev` |
| https://opencode.ai/config.json | JSON schema referenced by the docs as "the source of truth for available fields" (not opened directly; URL cited in https://opencode.ai/docs/config/) | current |

## Permissions format

### Config file paths

From https://opencode.ai/docs/config/ — OpenCode supports JSON and JSONC (comments, trailing commas) and recommends adding `"$schema": "https://opencode.ai/config.json"`:

- **User-level (global)**: `~/.config/opencode/opencode.json(c)` — "Put user settings for every project in the global configuration."
- **Project-level**: `opencode.json(c)` in the project, or `.opencode/opencode.json(c)` — "Put project settings in either of these files: `/home/user/projects/my-app/opencode.json(c)`, `/home/user/projects/my-app/.opencode/opencode.json(c)`". OpenCode searches from the current directory to the filesystem root: direct `opencode.json(c)` files are merged from the farthest directory to the closest, then files inside `.opencode` directories in the same order, so "every discovered `.opencode` config overrides every direct config".
- **System/managed (machine-wide)**: `/etc/opencode` (Linux), `/Library/Application Support/opencode` (macOS), `%ProgramData%\opencode` (Windows), plus MDM managed preferences (macOS) and a Windows registry key. "Managed settings have the highest precedence, so users and projects cannot override the values they set."

Documented precedence (lowest to highest): `~/.config/opencode/opencode.json` → repository `opencode.json` → nested package `opencode.json` → `/etc/opencode/opencode.json`. "The package config overrides matching settings from the repository config, which overrides the global config. The system config overrides all of them. Settings that do not conflict are preserved." (https://opencode.ai/docs/config/)

### Exact keys and structure

From https://opencode.ai/docs/permissions/ — permissions are an ordered array of rules under the top-level `permissions` key (the older V1 `permission` object with `bash` patterns is deprecated naming; V2 uses `permissions`, `shell`, `subagent`):

```jsonc
{
  "permissions": [
    { "action": "shell", "resource": "git push *", "effect": "ask" },
  ],
}
```

Each rule requires three string fields:

| Field | Meaning |
| --- | --- |
| `action` | Tool permission action (`read`, `edit`, `glob`, `grep`, `shell`, `subagent`, `skill`, `question`, `webfetch`, `websearch`, `generate_image`, `external_directory`, `<server>_<tool>` for MCP tools, `opencode_list_mcp_resources`, `opencode_read_mcp_resource`, `execute`; plugins may define more) |
| `resource` | Value being used — "such as a path, command, URL, query, skill ID, or agent ID" |
| `effect` | `allow`, `deny`, or `ask` |

For `shell`, the resource is the "Scanner-produced command string; compound commands may produce several" (each extracted subcommand and `cd` target is checked). For `read`, the resource is a "Location-relative internal path or canonical absolute external path". If no rule matches, OpenCode uses `ask`. Narrower per-agent rules can be set under `agents.<id>.permissions`.

**Pattern syntax** (https://opencode.ai/docs/permissions/): whole-value wildcards — `*` matches "zero or more characters, including `/`", `?` matches "exactly one character", everything else is literal. "A shell pattern ending in `*` also matches the command without arguments" — `{ "action": "shell", "resource": "git status *", "effect": "allow" }` "matches both `git status` and `git status --short`". For `external_directory`, `read`, and `edit` resources, a leading `~`, `~/`, `$HOME`, or `$HOME/` is expanded when configuration loads; "Shell resources remain raw command text and are not home-expanded."

### Exact syntax: one allowed and one denied command

Allowed command (https://opencode.ai/docs/permissions/):

```jsonc
{ "action": "shell", "resource": "git status *", "effect": "allow" }
```

Denied command (https://opencode.ai/docs/permissions/):

```jsonc
{ "action": "shell", "resource": "git push *", "effect": "deny" }
```

### How project and user layers combine

- **File layers** merge with the precedence above (project overrides global, system/managed overrides everything); "Settings that do not conflict are preserved" (https://opencode.ai/docs/config/).
- **Permission rules across layers**: "OpenCode combines rules in order and uses the last match. Lower-priority configuration is loaded first, global rules are appended next, and agent rules are appended last." (https://opencode.ai/docs/permissions/) — so higher-precedence files and agent rules land later in the ordered list and can override earlier rules.
- **Within one agent**: "Agent rules are appended after global rules; they do not replace the global array." (https://opencode.ai/docs/permissions/)

### What wins between allow and deny

- **Last matching rule wins**: "The last matching rule wins, so the specific exceptions follow the broad rule." (https://opencode.ai/docs/permissions/)
- **Multi-resource operations** (e.g. a patch touching several files, or a compound command): "Any `deny` denies the operation; otherwise any `ask` asks; otherwise the operation is allowed." (https://opencode.ai/docs/permissions/)
- **Saved "Allow always" approvals** are "durable, project-scoped `allow` rules" that "never override a configured `deny`" (https://opencode.ai/docs/permissions/).
- **Policies hard-deny on top**: a `tool.use` deny policy "hard-denies a permission check… after these rules and saved approvals run. It turns `allow` or `ask` into `deny` and never grants access"; "Global and Console-managed policies override project configuration" (https://opencode.ai/docs/permissions/, https://opencode.ai/docs/policies/).
- **Defaults**: if no rule matches, the effect is `ask`; every agent starts from a base policy of `{ "action": "*", "resource": "*", "effect": "allow" }` plus `ask` rules for `*.env` and `*.env.*` reads (https://opencode.ai/docs/permissions/).

## Verified example

From the permissions guide — https://opencode.ai/docs/permissions/ — copied verbatim ("A common setup is to ask before running shell commands, allow routine Git inspection, and always block pushes"):

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "permissions": [
    { "action": "shell", "resource": "*", "effect": "ask" },
    { "action": "shell", "resource": "git status *", "effect": "allow" },
    { "action": "shell", "resource": "git diff *", "effect": "allow" },
    { "action": "shell", "resource": "git push *", "effect": "deny" },
  ],
}
```

## Validation without a model

- **`opencode debug config`** — documented in the `opencode debug` section of the CLI reference ("Provides debugging and troubleshooting tools"), where it is listed alongside `opencode debug agents`, `opencode debug heap-dump`, and `opencode debug paths`, and described as a way to list configuration sources (https://opencode.ai/docs/cli/commands/). This inspects configuration without running a model. A dedicated "validate config" or permission dry-run/test command is **not documented**.
- **JSON Schema validation in editors**: "Add the `$schema` field to your configuration file to enable validation and autocomplete in editors that support JSON Schema"; "The complete OpenCode configuration schema is available at opencode.ai/config.json" and "Use the schema as the source of truth for available fields" (https://opencode.ai/docs/config/).
- **Policy statement validation**: "Statements that fail validation are dropped with a warning in the server log and the rest of the list still applies. Check the log after editing a `deny`." (https://opencode.ai/docs/policies/) — this requires a running server, not a model.

## Not expressible from permissions.toml

(a) **Command-prefix allow/deny lists** (`[bash]` allow / deny): **natively expressible.** Each prefix becomes one `shell` rule; a resource like `"git status *"` is a prefix-style pattern that also matches the bare command ("A shell pattern ending in `*` also matches the command without arguments", https://opencode.ai/docs/permissions/). Mapping caveats: the two canonical lists interleave into one ordered array where the **last matching rule wins**, so generated files must order broad rules before their exceptions; matching is done by OpenCode's shell scanner against each extracted subcommand and `cd` target ("compound commands may produce several" resources), and "if any `shell` deny rule applies" an unanalyzable command (e.g. `eval`, malformed syntax) "fails with a scanner error" (https://opencode.ai/docs/permissions/).

(b) **Extra deny list for unattended sessions** (`[autonomous]` deny): **no native equivalent.** No "unattended session" concept or session-state-dependent rule set is documented anywhere in the sources read. Closest approximate mapping: `policies` with `tool.use` `deny` statements (e.g. `{ "action": "tool.use", "resource": "shell:rm *", "effect": "deny" }`) are "binary, never prompt, and only ever tighten", apply "after agent rules and saved approvals", "turns `allow` or `ask` into `deny` and never grants access", and global/managed policies "override project configuration" (https://opencode.ai/docs/policies/, https://opencode.ai/docs/permissions/). But such hard denies apply to **all** sessions, not only unattended ones, so the "extra denies only when nobody is watching" semantics is lost. Related: `opencode run --auto` "Auto-approve permissions that are not explicitly denied" (https://opencode.ai/docs/cli/commands/), so explicit denies (and policies) still hold in scripted runs — but there is still no separate unattended-only deny list.

(c) **Read-path grants** (`[read]` tools + paths): **expressible, approximately.** The built-in read tool is controlled by the `read` action with path resources, and folders outside the working tree are natively supported: "A path outside both the active Location and its non-root project worktree is checked against `external_directory` before its `read` or `edit` rules" — the documented example allows `external_directory` and `read` for `~/projects/reference/*` while denying `edit` there (https://opencode.ai/docs/permissions/). Caveats when mapping: the default base policy **allows** `external_directory` ("the default policy allows `external_directory`, so external paths are not prompted unless you add a rule"), so grants are permissive-by-default rather than opt-in; explicit external paths are canonicalized before matching; and `read` resources are "Location-relative internal path or canonical absolute external path" (https://opencode.ai/docs/permissions/). A canonical per-tool allow list has no single equivalent — the doc instead models read-like tools as separate `read`, `glob`, and `grep` actions (https://opencode.ai/docs/permissions/).
