# Antigravity CLI

Research notes on Antigravity CLI (`agy`, version 1.5.13), for mapping `permissions.toml` to generated harness permission configs. Official documentation: https://antigravity.google/docs/cli/.

## Documentation read

All sources are the official documentation pages. They are undated living pages: they cite behavior "in v1.5.14+", while the version installed when this note was written is **1.5.13**, so a few details below may not apply to it yet.

| URL | What it documents | Version |
| --- | --- | --- |
| https://antigravity.google/docs/cli/permissions | CLI fine-grained permissions, action(target) schema, precedence rules, default behaviors, execution modes, and examples | current (undated page; mentions v1.5.8+ and v1.5.14+) |
| https://antigravity.google/docs/cli/settings | Configuration file location, schema validation, `permissions` object, execution modes, tool permissions, and overrides | current (undated page; mentions v1.5.8+ and v1.5.14+) |

---

## Permissions format

Antigravity CLI uses a fine-grained permissions engine where every sensitive operation is represented as a permission resource formatted as `action(target)` ([permissions](https://antigravity.google/docs/cli/permissions)).

### Config file paths

- **Global settings**: `~/.gemini/antigravity-cli/settings.json` ([settings](https://antigravity.google/docs/cli/settings)).
- **Project settings file**: its path is **not documented** for the CLI. The docs give workspace paths under `.agents/` only for hooks, MCP servers and plugins (`<workspace>/.agents/hooks.json`, `mcp_config.json`, `plugins/`), not for `settings.json`. `agy --settings <json or file>` overrides keys for one session without saving them ([settings](https://antigravity.google/docs/cli/settings)).

### Exact keys and structure

The `permissions` object in `settings.json` contains three arrays: `allow`, `ask`, and `deny`. Each rule is an `action(target)` string, such as `command(git status)` or `read_file(/path)` ([permissions](https://antigravity.google/docs/cli/permissions), [settings](https://antigravity.google/docs/cli/settings)).

Supported actions and target formats ([permissions](https://antigravity.google/docs/cli/permissions)):

| Action | Target Format | Default Fallback |
| --- | --- | --- |
| `read_file` | `read_file(/path)`, `read_file(dir)`, or `read_file(*)` | Ask (Auto-allowed in workspace, and outside workspace in auto mode in v1.5.14+) |
| `write_file` | `write_file(/path)` or `write_file(*)` | Ask (Auto-allowed in workspace) |
| `read_url` | `read_url(domain)` or `read_url(*)` | Ask |
| `execute_url` | `execute_url(domain)` or `execute_url(*)` | Ask |
| `command` | `command(prefix)`, `command(regex:pattern)`, or `command(*)` | Ask |
| `unsandboxed` | `unsandboxed(prefix)`, `unsandboxed(regex:pattern)`, or `unsandboxed(*)` | Ask (Business and enterprise accounts only; ignored for other accounts) |
| `mcp` | `mcp(server/tool)`, `mcp(server/*)`, or `mcp(*)` | Ask |

### Exact syntax: one allowed and one denied command

`command(prefix)` "matches command prefixes word-by-word literally by default on POSIX shells"; `command(regex:pattern)` uses a regular expression ([permissions](https://antigravity.google/docs/cli/permissions)). Caveats: on POSIX shells a prefix allow rule requires a **full-line exact match** when the command sets or exports execution-hijacking variables (`PATH`, `HOME`, `LD_*`, `NODE_OPTIONS`, `GIT_SSH_COMMAND`…), directly or through wrappers such as `env`; on Windows shells (PowerShell, pwsh, Command Prompt) **all** commands require a full-line exact match by default (v1.5.8+). Implicit rules: allowing `write_file` on a path grants `read_file` on it; denying `read_file` on a path denies `write_file` on it.

- Allowed: `command(git)` ([permissions](https://antigravity.google/docs/cli/permissions)).
- Denied: `command(rm -rf)` ([permissions](https://antigravity.google/docs/cli/permissions)).

### How project and user layers combine

The CLI combines rules from the **Global scope** (user settings) with rules in the **Project** and **Shared scopes** ([settings](https://antigravity.google/docs/cli/settings)). Project and Shared scopes are not documented beyond this statement.

### What wins between allow and deny

Precedence rule: **Deny > Ask > Allow**. For example, if `command(*)` is in the `ask` list and `command(git)` is in the `allow` list, the `ask` rule takes precedence and prompts before every command ([permissions](https://antigravity.google/docs/cli/permissions)).

### Verified example

```json
{
  "permissions": {
    "allow": [
      "command(git)",
      "command(regex:npm run (build|lint|test))",
      "read_file(/var/log/app)",
      "write_file(/tmp/build-output)",
      "read_url(google.com)",
      "mcp(linter/*)"
    ],
    "deny": [
      "command(rm -rf)",
      "command(regex:curl .*)",
      "command(sudo)",
      "read_file(/home/user/.aws)",
      "write_file(/home/user/.ssh)"
    ],
    "ask": ["command(*)", "execute_url(aws.amazon.com)", "mcp(sql/execute_mutation)"]
  }
}
```
([permissions](https://antigravity.google/docs/cli/permissions)).

### Validation without a model

The CLI validates keys supplied with `--settings` against the `settings.json` schema. Values are validated for the current session only and are never saved back to disk ([settings](https://antigravity.google/docs/cli/settings)).

Checked on `agy` 1.5.13 (2026-12-20) with a bogus setting, no network and no model:

- an unknown top-level key (`{"nope":1}`) fails at once: `Error: --settings: unknown setting "nope"`, exit 1;
- a wrong type on a known key (`{"permissions":"x"}`, `{"permissions":{"allow":[1]}}`) fails the same way;
- an unknown key nested in `permissions` (`{"permissions":{"bogus":[]}}`) is **accepted**: validation does not reach inside `permissions`, so agent-perms must not rely on it to catch typos;
- a valid `permissions` object gets past validation, then waits for a login (`Authentication required`). A load check in CI therefore detects rejected files, not a successful load, unless the runner is logged in;
- `--settings` also accepts a file path (`agy --settings FILE`), checked with an unknown key.

### Where the rules are read (verified 2026-12-20)

With a scratch `HOME` (never the real one), agy 1.5.13 reads:

- `~/.gemini/antigravity-cli/settings.json`, key `permissions`: **read**, both `allow` and `deny` appear in the session settings. This is the global file to use.
- `~/.gemini/config/config.json`, `userSettings.globalPermissionGrants`: loaded as "stored shared config" (the store the "always allow" choice writes to), but it does not show in the printed session permissions. Whether those stored grants still apply in a real run is **not verified**: it needs a session that asks for a tool, which needs a model. agent-perms never writes this file.
- With `--settings` carrying `permissions.allow`, the session `allow` **replaces** the stored `allow` list for the session (the real config held 20 stored grants; the session log showed 1). `deny` replacement was not observed either way.

### Not expressible from permissions.toml

The `@clmrb/agent-perms` package generates configs from a `permissions.toml` file with:
- (a) Lists of allowed/denied command prefixes (`[bash]`).
- (b) Additional denials for autonomous sessions (`[autonomous]`).
- (c) Allowed read paths (`[read]`).

Comparison with Antigravity CLI permissions:

- **(a) Lists of command prefixes**:
  **Expressed natively** via `command(prefix)` in `allow`/`deny`/`ask` arrays ([permissions](https://antigravity.google/docs/cli/permissions)).
- **(b) Additional denials for autonomous sessions**:
  **Not expressible natively, handled by a second session file**: `agy --settings` takes a file for one session, so agent-perms generates an autonomous settings file (deny = `[bash] deny` + `[autonomous] deny`) that only an autonomous launcher passes. Antigravity CLI uses execution modes (`--mode accept-edits|auto|plan`) and `toolPermission` (e.g., `strict`, `always-proceed`, `proceed-in-sandbox`) to control behavior, but these are global or per-session settings, not scoped to autonomous sessions. Deny rules apply in every mode ([permissions](https://antigravity.google/docs/cli/permissions), [settings](https://antigravity.google/docs/cli/settings)).
- **(c) Allowed read paths**:
  **Expressed natively** via `read_file(/path)` or `read_file(dir)` in `allow`/`deny`/`ask` arrays ([permissions](https://antigravity.google/docs/cli/permissions)).

### Refused rules (agent-perms `agy`)

agent-perms refuses, with a ConfigError (exit 2), rather than widen a rule: a `regex:` prefix (agy would read it as a regular expression), a prefix with `*`, parentheses, blanks around it or empty, a relative or wildcard read path, and read paths with a read tool other than `read_file`.
