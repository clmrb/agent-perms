# OpenAI Codex CLI

Research notes on OpenAI Codex CLI (the open-source terminal coding agent from OpenAI), for mapping `permissions.toml` to generated harness permission configs. Official repository: https://github.com/openai/codex — verified (releases are published under this repository as `rust-v*` tags). Official documentation site: https://developers.openai.com/codex — verified (its pages state: "For the complete documentation index, see llms.txt. Markdown versions of documentation pages are available by appending `.md` to the page URL."). The npm package is `@openai/codex`.

## Documentation read

All sources are the official documentation site (developers.openai.com/codex) or the official GitHub repository (github.com/openai/codex). The latest release on https://github.com/openai/codex/releases is **0.179.0** (marked "Latest", tag `rust-v0.179.0`, released 17 Dec; pre-releases 0.180.0-alpha.x follow it). The documentation pages are undated, versionless living pages: they do not pin a release number, but they document the current CLI — e.g. the permissions page references client compatibility "until every client runs Codex 0.138.0 or later" and documents current behavior such as the retirement of `approval_policy = "untrusted"`. The documentation read therefore describes the **current release line, as of 0.179.0**.

| URL | What it documents | Version |
| --- | --- | --- |
| https://developers.openai.com/codex/config-basic | Config file locations (`~/.codex/config.toml`, project `.codex/config.toml`), trust model, full configuration precedence order, `-c`/`--config` overrides (read in full) | current / 0.179.x |
| https://developers.openai.com/codex/config-reference | Searchable reference of config keys: `sandbox_mode`, `approval_policy` (incl. `granular`), `sandbox_workspace_write.*`, `windows.sandbox`, `[features]`, `[projects]` (read in full) | current / 0.179.x |
| https://developers.openai.com/codex/agent-approvals-security | Sandbox and approvals model, retirement of `untrusted`, `[sandbox_workspace_write] network_access`, `network_proxy` domain rules, protected paths in writable roots, common sandbox/approval flag combinations, `config.toml` examples, `codex sandbox` test commands (read in full) | current / 0.179.x |
| https://developers.openai.com/codex/concepts/sandboxing/ | Sandbox concept page: what the sandbox covers, sandbox modes (`read-only`, `workspace-write`, `danger-full-access`), approval policies, pointer to the rules mechanism (read in full) | current / 0.179.x |
| https://developers.openai.com/codex/rules | The rules (execpolicy) mechanism: `.rules` Starlark files, `prefix_rule()` fields (`pattern`, `decision` = `allow`/`prompt`/`forbidden`, `justification`, `match`/`not_match`), layer scanning, compound-command splitting, `codex execpolicy check` (read in full) | current / 0.179.x |
| https://developers.openai.com/codex/permissions | Beta "permission profiles": `default_permissions`, `[permissions.<name>]`, `extends`, `workspace_roots`, per-path filesystem rules (`read`/`write`/`deny`), network domain rules (read in full) | current / 0.179.x |
| https://developers.openai.com/codex/cli/reference | CLI command reference: `codex doctor`, `codex execpolicy` ("Check `execpolicy` rule files before you save them"), `codex features` (`$CODEX_HOME/config.toml`), `codex exec` (read in full) | current / 0.179.x |
| https://github.com/openai/codex/releases | Releases page: **0.179.0** marked "Latest" (tag `rust-v0.179.0`); pre-releases 0.180.0-alpha.x above it | 0.179.0 |

## Permissions format

Codex restricts shell commands and file access through three cooperating mechanisms: (1) the OS-enforced **sandbox** plus **approval policy** configured in TOML, (2) **rules** (execpolicy) — Starlark `.rules` files with command-prefix rules, and (3) the beta **permission profiles** system with per-path filesystem and network rules. The docs describe their interaction as: "The sandbox limits what Codex can do on its own. The approval policy determines when Codex needs permission." (https://developers.openai.com/codex/concepts/sandboxing/), and "Rules let you allow, prompt, or forbid command prefixes outside the sandbox" (https://developers.openai.com/codex/concepts/sandboxing/).

### Config file paths

From https://developers.openai.com/codex/config-basic — "Codex stores user-level configuration at `~/.codex/config.toml`. To scope settings to a specific project or subfolder, add a `.codex/config.toml` file in your repo." Project `.codex/` layers load "only when you trust the project". The full set of documented layers:

- **User-level**: `~/.codex/config.toml` (feature-flag docs also refer to this location as `$CODEX_HOME/config.toml`, https://developers.openai.com/codex/cli/reference).
- **Project-level**: `.codex/config.toml` in the repo (trusted projects only).
- **Profile files**: `~/.codex/profile-name.config.toml`, selected with `codex --profile profile-name` (https://developers.openai.com/codex/config-basic).
- **System**: `/etc/codex/config.toml` on Unix, "if present" (https://developers.openai.com/codex/config-basic).

### Exact keys and structure (TOML, `config.toml`)

From https://developers.openai.com/codex/config-reference and https://developers.openai.com/codex/agent-approvals-security:

| Key | Type / values | Meaning |
| --- | --- | --- |
| `sandbox_mode` | `read-only \| workspace-write \| danger-full-access` | "Sandbox policy for filesystem and network access during command execution." |
| `approval_policy` | `on-request \| never \| { granular = { sandbox_approval = bool, rules = bool, mcp_elicitations = bool, request_permissions = bool, skill_approval = bool } }` | "Controls when Codex pauses for approval before executing commands." "`untrusted` is unsupported, and `on-failure` is deprecated." |
| `sandbox_workspace_write.writable_roots` | `array<string>` | "Additional writable roots when `sandbox_mode = \"workspace-write\"`." |
| `sandbox_workspace_write.network_access` | boolean | "Allow outbound network access inside the workspace-write sandbox." |
| `sandbox_workspace_write.exclude_tmpdir_env_var` / `.exclude_slash_tmp` | boolean | Exclude `$TMPDIR` / `/tmp` from writable roots in workspace-write mode. |
| `[projects."<path>"] trust_level = "untrusted"` | table | Stricter per-project setting in user-level config: commands "require approval unless an execution-policy rule allows them. This also disables project-local configuration." (https://developers.openai.com/codex/agent-approvals-security) |

Sandbox modes, per https://developers.openai.com/codex/concepts/sandboxing/: "`read-only`: The agent can inspect files, but it can't edit files or run commands without approval. `workspace-write`: The agent can read files, edit within the workspace, and run routine local commands inside that boundary. This is the default low-friction mode for local work. `danger-full-access`: The agent runs without sandbox restrictions."

Command allow/deny is **not** a TOML key: it lives in separate **rules files** — Starlark `.rules` files "under a `rules/` folder next to an active config layer (for example, `~/.codex/rules/default.rules`)" at the user layer, and project-local rules "under `<repo>/.codex/rules/`" which "load only when the project `.codex/` layer is trusted". "Codex scans `rules/` under every active config layer at startup." Rules "are experimental and may change". (https://developers.openai.com/codex/rules)

`prefix_rule()` supports these fields (https://developers.openai.com/codex/rules):

- `pattern` **(required)**: "A non-empty list that defines the command prefix to match. Each element is either a literal string (for example, `\"pr\"`), or a union of literals (for example, `[\"view\", \"list\"]`) to match alternatives at that argument position." Codex "treats the command as a list of arguments (like what `execvp(3)` receives)".
- `decision` **(defaults to `\"allow\"`)**: `allow` ("Run the command outside the sandbox without prompting"), `prompt` ("Prompt before each matching invocation"), or `forbidden` ("Block the request without prompting").
- `justification` **(optional)**: human-readable reason.
- `match` / `not_match` **(defaults to `[]`)**: "Examples that Codex validates when it loads your rules."

Compound commands: Codex treats `bash -c`/`bash -lc` (and `zsh`/`sh` equivalents) specially — if the script is a linear chain of plain words joined by safe operators, Codex "parses it (using tree-sitter) and splits it into individual commands before applying your rules", and "the most restrictive result wins". Otherwise "the entire invocation is treated as `[\"bash\", \"-lc\", \"<full script>\"]`". (https://developers.openai.com/codex/rules)

Beta **permission profiles** (https://developers.openai.com/codex/permissions): `default_permissions = "<profile>"` selects a built-in (`:read-only`, `:workspace`, `:danger-full-access`) or a named profile under `[permissions.<name>]`, with `extends`, `[permissions.<name>.workspace_roots]`, `[permissions.<name>.filesystem]` mapping paths to `read`, `write`, or `deny` (subpaths scoped as `[permissions.<name>.filesystem."<path>"]."<subpath>"]`), and `[permissions.<name>.network]` with `enabled` and `domains` (`allow`/`deny`). Note: "Permission profiles do not compose with the older sandbox settings. Configure either `default_permissions` and `[permissions]`, or `sandbox_mode` / `sandbox_workspace_write`, but not both."

### Exact syntax: one allowed and one denied command

The docs document the rule-call form with a single verbatim example (shown below, using `decision = "prompt"`); an **allowed** command rule uses the documented default decision `allow`, and a **denied** command rule uses the documented value `forbidden` (https://developers.openai.com/codex/rules):

```python
# Allow `git status ...` to run outside the sandbox without prompting.
prefix_rule(
    pattern = ["git", "status"],
    decision = "allow",
)

# Deny `rm ...` commands without prompting.
prefix_rule(
    pattern = ["rm"],
    decision = "forbidden",
)
```

(Both snippets follow the documented `prefix_rule` fields; the docs' own verbatim example uses `decision = "prompt"` — see "Verified example".)

### How project and user layers combine

From https://developers.openai.com/codex/config-basic — "Codex resolves values in this order (highest precedence first):

1. CLI flags and `--config` overrides
2. Project config files: `.codex/config.toml`, ordered from the project root down to your current working directory (closest wins; trusted projects only)
3. Profile files selected with `--profile profile-name` (`~/.codex/profile-name.config.toml`)
4. User config: `~/.codex/config.toml`
5. Cloud-managed `config.toml` defaults, when delivered for the signed-in workspace
6. System config (if present): `/etc/codex/config.toml` on Unix
7. Built-in defaults"

"If you mark a project as untrusted, Codex skips project-scoped `.codex/` layers, including project-local config, hooks, and rules. User and system config still load, including user/global hooks and rules." (https://developers.openai.com/codex/config-basic)

Rules are additive across layers: "Codex scans `rules/` under every active config layer at startup" — so a user-layer rule and a project-layer rule can both apply to one command. (https://developers.openai.com/codex/rules) Permission profiles "also use the normal config-layer model. Higher-precedence layers can add or replace entries under the same profile name without restating the whole profile." (https://developers.openai.com/codex/permissions)

### What wins between allow and deny

- **Command rules**: "Codex applies the most restrictive decision when more than one rule matches (`forbidden` > `prompt` > `allow`)." (https://developers.openai.com/codex/rules)
- **Network domains** (`network_proxy` and profile `network.domains`): "`deny` always wins over `allow`, and global `*` is only valid for allow rules." (https://developers.openai.com/codex/agent-approvals-security; same for profiles at https://developers.openai.com/codex/permissions)
- **Permission-profile filesystem rules**: "`deny` denies access and wins over equally specific `write` or `read` entries", and "narrower deny rules stay in force even when a broader path is readable or writable". (https://developers.openai.com/codex/permissions)

## Verified example

Copied verbatim from https://developers.openai.com/codex/rules ("This example prompts before allowing `gh pr view` to run outside the sandbox."):

```python
# Prompt before running commands with the prefix `gh pr view` outside the sandbox.
prefix_rule(
    # The prefix to match.
    pattern = ["gh", "pr", "view"],

    # The action to take when Codex requests to run a matching command.
    decision = "prompt",

    # Optional rationale for why this rule exists.
    justification = "Viewing PRs is allowed with approval",

    # `match` and `not_match` are optional "inline unit tests" where you can
    # provide examples of commands that should (or should not) match this rule.
    match = [
        "gh pr view 7888",
        "gh pr view --repo openai/codex",
        "gh pr view 7888 --json title,body,comments",
    ],
    not_match = [
        # Does not match because the `pattern` must be an exact prefix.
        "gh pr --repo openai/codex view 7888",
    ],
)
```

## Validation without a model

Documented CLI commands that load or check the permission configuration without running a model:

- **`codex execpolicy check`** — "Use `codex execpolicy check` to test how your rules apply to a command" (https://developers.openai.com/codex/rules), verbatim:

  ```shell
  codex execpolicy check --pretty \
    --rules ~/.codex/rules/default.rules \
    -- gh pr view 7888 --json title,body,comments
  ```

  "The command emits JSON showing the strictest decision and any matching rules... Use more than one `--rules` flag to combine files". The CLI reference adds: "Check `execpolicy` rule files before you save them... The `execpolicy` command is currently in preview." (https://developers.openai.com/codex/cli/reference)
- **`codex doctor`** — "Generate a local diagnostic report... The report checks installation, configuration, authentication, runtime, Git, terminal, app-server, and thread inventory health." (https://developers.openai.com/codex/cli/reference) This is the closest documented config-validation command; a dedicated "validate config.toml" command is not documented.
- **`codex sandbox <platform>`** (alias `codex debug`) — "To see what happens when a command runs under the Codex sandbox, use these Codex CLI commands": `codex sandbox macos [--permissions-profile <name>] [--log-denials] [COMMAND]...`, likewise `codex sandbox linux` / `codex sandbox windows` (https://developers.openai.com/codex/agent-approvals-security).

A documented config dry-run/print-config command for `config.toml` itself: **not documented**.

## Not expressible from permissions.toml

Mapping of the canonical `permissions.toml` rules to Codex CLI (assessment against the sources above):

- **(a) `[bash]` command-prefix allow/deny lists — expressible, with caveats.** The rules mechanism is a close native equivalent: `prefix_rule(pattern = ["cmd", "arg", ...], decision = "allow")` for allow entries and `decision = "forbidden"` for deny entries, with most-restrictive-wins across all loaded layers (https://developers.openai.com/codex/rules). Caveats: the mechanism is "experimental and may change"; the pattern is a token-list prefix of the argument vector (not a string prefix); and rules govern "which commands Codex can run outside the sandbox" — i.e. sandbox escalations — rather than redefining what the sandbox itself already permits (https://developers.openai.com/codex/rules, https://developers.openai.com/codex/concepts/sandboxing/).
- **(b) `[autonomous]` extra deny list for unattended sessions — not expressible.** The documentation has no concept of an "unattended session" and no session-state-dependent rule set. Nothing documented lets a second, stricter deny list activate when a session runs without supervision. Approximations exist but are not documented for this purpose: a stricter `--profile` config file or a non-interactive `codex exec --sandbox read-only --ask-for-approval never` run (https://developers.openai.com/codex/agent-approvals-security) can carry different settings, but tying extra denies to unattended state is not documented.
- **(c) `[read]` read-path grants (folders the built-in read tool may read outside the working tree) — not expressible in the classic sandbox config; approximately expressible via the beta permission profiles.** The classic `sandbox_mode` / `sandbox_workspace_write` settings expose no per-path read grants: the sandbox modes scope writes and network (`writable_roots` adds write roots, not read roots), and how the built-in read tool's path scope outside the working tree is configured is not documented. The beta permission-profile system does provide per-path filesystem rules with a `read` value (`[permissions.<name>.filesystem."<path>"] = "read"`, subpath scoping supported), which can grant read access to folders, but it is beta, "under active development and may change", and "do[es] not compose with the older sandbox settings" (https://developers.openai.com/codex/permissions).
