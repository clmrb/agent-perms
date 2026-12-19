# Pi (pi-mono)

Research notes on Pi, the open-source terminal AI coding agent by Mario Zechner (badlogic), for mapping `permissions.toml` to generated harness permission configs. Official repository: https://github.com/badlogic/pi-mono (a monorepo whose `packages/coding-agent` package is the agent; the repository has been transferred to the `earendil-works` organization — the `badlogic/pi-mono` URLs still resolve and redirect to `earendil-works/pi`, and the README's development section says `git clone https://github.com/earendil-works/pi`, https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent). Official site: https://pi.dev; official documentation: https://pi.dev/docs (the same Markdown files that live in the repository at `packages/coding-agent/docs/`). Verified: Pi is a coding agent with built-in tools (`read`, `bash`, `powershell`, `edit`, `write`, `grep`, `find`, `ls` per [settings.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/settings.md)), persistent sessions ([how-pi-works.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/how-pi-works.md)), and an extension system ([extensions.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/extensions.md)).

## Documentation read

All sources are the official repository (`badlogic/pi-mono` → `earendil-works/pi`) or the official site `pi.dev`. Current version: the latest release is **v1.10.0** (marked "Latest" on https://github.com/badlogic/pi-mono/releases, released Dec 11, 2026). The documentation pages live in the repository's `main` branch and were read from `main` (files last changed Dec 18–19, 2026, i.e. after the v1.10.0 release), so the documentation read describes **`main` of the monorepo, which is the current line ahead of release v1.10.0**. No version selector exists on the docs; the pages are not tagged per release.

| URL | What it documents | Version |
| --- | --- | --- |
| https://github.com/badlogic/pi-mono and https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent | Repository and `coding-agent` package READMEs (what Pi is, install, repo moved to `earendil-works/pi`) | `main` |
| https://github.com/badlogic/pi-mono/releases | Release list | v1.10.0 latest |
| https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/configuration.md | Config file locations (agent dir + project `.pi`), layering (read in full) | `main` |
| https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/settings.md | Settings reference for `settings.json` (read in full) | `main` |
| https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/security.md | Safety model, project trust (read in full) | `main` |
| https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/how-pi-works.md | Architecture, tools, sessions, "Trust and permissions" (read in full) | `main` |
| https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/cli.md | CLI commands and flags (read in full) | `main` |
| https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/extensions.md | Extension API, events, `tool_call` handler. Note: this file is ~160 KB; the web reader truncated it, so roughly the first third was read in full (Quick Start, extension locations, available imports, handler composition, startup/session/agent events through `turn_start`/`turn_end`) | `main` (partial) |
| https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/shell-aliases.md | How Pi runs shell commands, `shellPath`, `shellCommandPrefix` (read in full) | `main` |
| https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/containerization.md | Isolation options (Docker, Docker Sandboxes, OpenShell, Gondolin) (read in full) | `main` |
| https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/skills.md | Skills; `allowed-tools` frontmatter field (read in full) | `main` |
| https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent/examples/extensions (README.md) | Official example extensions, incl. the "Lifecycle & Safety" list (`permission-gate.ts`, `protected-paths.ts`, `gondolin/`) | `main` |
| https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/examples/extensions/permission-gate.ts | Official permission-gate extension example (read in full) | `main` |
| https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/examples/extensions/protected-paths.ts | Official path-protection extension example (read in full) | `main` |
| https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/examples/extensions/bash-spawn-hook.ts | Official bash-tool override example with `spawnHook` (read in full) | `main` |
| https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent/schemas | JSON schemas: `settings.schema.json`, `mcp.schema.json`, `models.schema.json`, `keybindings.schema.json`, `theme.schema.json` | `main` |
| https://pi.dev and https://pi.dev/docs | Official site and documentation mirror | current |

## Permissions format

**Pi has no native permission, allowlist, or approval system for tool or shell use.** Nothing in its configuration files accepts an allow or deny list of commands, paths, or tools beyond enabling/disabling whole tools. Evidence:

- The complete settings reference ([settings.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/settings.md), read in full) contains **no** permission, allow, deny, or approval key. The only tool-related setting is `defaultTools` (which *whole* tools are enabled at startup), and the only shell settings are `shellPath` (which bash executable to use) and `shellCommandPrefix` (a prefix prepended to every shell command).
- "Pi can read, change, and execute files with the permissions of the account that started it, and it **does not ask for approval before every tool call**." — [security.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/security.md)
- "Enabled tools use the operating-system permissions of the Pi process." — [how-pi-works.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/how-pi-works.md) ("Trust and permissions")
- "Project trust does not limit what tool calls can access or affect." and "lack of a built-in sandbox" being outside the security boundary — [security.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/security.md). Project trust only gates *loading of project resources*, not what loaded tools may do.
- The skills spec's `allowed-tools` frontmatter field ("Experimental pre-approved tool list") is "**parsed but ignored by Pi**" — [skills.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/skills.md).
- The extension docs list "Permission gates (confirm before `rm -rf`, `sudo`, etc.)" and "Path protection (block writes to `.env`, `node_modules/`)" as *example use cases for extensions*, i.e. enforcement is expected to be written as extension code, not configured — [extensions.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/extensions.md). The same is true of isolation: the documented answer to "what can commands touch" is external isolation (containers, VMs, the Gondolin micro-VM extension), not a config allowlist — [containerization.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/containerization.md).

Because there is no native permission format, there is no native allow/deny command syntax, no native allow-vs-deny precedence rule ("not documented" — the concept does not exist), and `permissions.toml` cannot be mapped to a Pi config file. What follows documents what Pi *does* load, and the candidate targets an `agent-perms` generator could emit instead.

### Config files Pi does load

From [configuration.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/configuration.md) and [settings.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/settings.md):

- **User level — the agent directory**, default `~/.pi/agent` (relocatable with the `PI_CODING_AGENT_DIR` environment variable or the `--agent-dir` CLI flag):
  - `settings.json` — user settings (models, thinking, tools, shell, resource paths, Pi package declarations).
  - `mcp.json` — MCP servers available in every project; `keybindings.json`; `models.json` (endpoints/models); `auth.json` (credentials).
  - `AGENTS.md`/`CLAUDE.md` etc. — user instructions; `SYSTEM.md` replaces the system prompt; `APPEND_SYSTEM.md` appends to it.
  - `extensions/` — user extensions (TypeScript modules); `skills/`, `prompts/`, `themes/`.
  - `trust.json` — saved project-trust decisions ([security.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/security.md)).
- **Project level — `.pi/` in the working directory** (loaded only after [project trust](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/security.md) is granted; the only exception is `sessionDir`, read before trust):
  - `.pi/settings.json` — project settings; `.pi/mcp.json` — project MCP servers.
  - `.pi/SYSTEM.md` / `.pi/APPEND_SYSTEM.md` — system-prompt override/append.
  - `.pi/extensions/`, `.pi/skills/`, `.pi/prompts/`, `.pi/themes/`.
- **Layering**: "Project settings override agent-directory settings. Resource lists are combined." — [settings.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/settings.md). For `SYSTEM.md`/`APPEND_SYSTEM.md` the trusted project file takes precedence and files with the same name are not combined ([configuration.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/configuration.md)). For tools specifically: "Project settings apply on top of user settings: a project list with only `+name` and `-name` entries changes the user's selection, and a project list with a plain name replaces it." ([settings.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/settings.md))

### Closest native knobs (what the docs do offer)

- `defaultTools` — string array of tool names; plain names replace the default selection (`read`, `bash`, `edit`, `write`), `+name` adds a tool, `-name` removes one; whole-tool granularity only ([settings.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/settings.md)). CLI equivalent `--tools`, plus `--no-tools` / `--no-builtin-tools` ([cli.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/cli.md)).
- `shellPath` — "Custom shell executable path" for the Bash used by the `bash` tool and `!`/`!!` commands ([settings.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/settings.md), [shell-aliases.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/shell-aliases.md)).
- `shellCommandPrefix` — "Prefix prepended to every shell command"; Pi joins prefix and command with a newline; applies to both the built-in `bash` tool and user-entered `!`/`!!` commands ([settings.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/settings.md), [shell-aliases.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/shell-aliases.md)).
- `defaultProjectTrust` (`"ask"` by default) and `--approve` / `--no-approve` — trust decisions for project configuration ([security.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/security.md), [cli.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/cli.md)).
- `-ne`, `--no-extensions` — disables discovered, configured, and built-in extensions for one run; explicit `-e` paths still load ([cli.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/cli.md)).

## Candidate targets

Trade-offs only; the choice is not made here. Since there is no native permission config to generate, `agent-perms` would have to target one of the mechanisms below (or emit documentation that Pi cannot be constrained).

### (a) A Pi extension that intercepts tool calls

Extensions are TypeScript modules auto-discovered from `~/.pi/agent/extensions/` (global, all projects) or `.pi/extensions/` (project-local, loaded only after project trust), or loaded ad hoc with `pi -e ./path.ts`; auto-discovered extensions hot-reload with `/reload`; no build step (loaded via jiti). They run inside the Pi process with the same OS permissions ([extensions.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/extensions.md)). The interception point is the `tool_call` event: for a tool call that executes, handlers run `tool_execution_start` → "`tool_call` (can block or mutate input)" → `tool_result` → `tool_execution_end`, and "a blocked or aborted call skips execution and `tool_result`" ([extensions.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/extensions.md)). Handler composition documents in-place mutation of `tool_call.input` and the "Gate" pattern; the docs also advise that "gate handlers should fail closed when their safety decision cannot be made" ([extensions.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/extensions.md)). The official `permission-gate.ts` example shows the idiom; copied verbatim from https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/examples/extensions/permission-gate.ts:

```typescript
/**
 * Permission Gate Extension
 *
 * Prompts for confirmation before running potentially dangerous bash commands.
 * Patterns checked: rm -rf, sudo, chmod/chown 777
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

export default function (pi: ExtensionAPI) {
	const dangerousPatterns = [/\brm\s+(-rf?|--recursive)/i, /\bsudo\b/i, /\b(chmod|chown)\b.*777/i];

	pi.on("tool_call", async (event, ctx) => {
		if (event.toolName !== "bash") return undefined;

		const command = event.input.command as string;
		const isDangerous = dangerousPatterns.some((p) => p.test(command));

		if (isDangerous) {
			if (!ctx.hasUI) {
				// In non-interactive mode, block by default
				return { block: true, reason: "Dangerous command blocked (no UI for confirmation)" };
			}

			const choice = await ctx.ui.select(`⚠️ Dangerous command:\n\n  ${command}\n\nAllow?`, ["Yes", "No"]);

			if (choice !== "Yes") {
				return { block: true, reason: "Blocked by user" };
			}
		}

		return undefined;
	});
}
```

- **Could enforce**: (a) `[bash]` allow/deny command-prefix lists — inspect `event.input.command` when `event.toolName === "bash"`, block on deny (or, for an allowlist, block everything not matching an allowed prefix; both semantics are just generated code, Pi defines neither). It also covers user-entered `!`/`!!` shell commands, since the docs list `user_bash` as "(can intercept)" ([extensions.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/extensions.md)). (b) `[autonomous]` extra denies — `ctx.hasUI` distinguishes interactive TUI runs from print/JSON/RPC (non-interactive) runs, and the official example already blocks by default when `!ctx.hasUI` ([permission-gate.ts](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/examples/extensions/permission-gate.ts)), so a stricter list for unattended runs is straightforward. (c) `[read]` tools + paths — the same `tool_call` gate can inspect `read`/`grep`/`find`/`ls` calls and block paths outside the granted set; the official `protected-paths.ts` example does exactly this shape of check for `write`/`edit` ([protected-paths.ts](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/examples/extensions/protected-paths.ts)). All three rule classes can live in one extension, i.e. one generated artifact covers the whole `permissions.toml`.
- **Could not enforce / limits**: a *human walking away from an otherwise interactive session* is not distinguishable — `ctx.hasUI` is true the whole time, so "unattended interactive" (the exact `[autonomous]` scenario) can only be approximated by non-interactive detection. Prefix matching on raw shell text is inherently approximate (quoting, `sh -c`, `env cmd`, obfuscation) — as it is for any text-based allowlist. The gate only sees tool calls that reach execution-time dispatch: "An unknown tool or invalid arguments skip `tool_call`" ([extensions.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/extensions.md)) — irrelevant for well-formed calls, but it means the extension cannot log veto unknown-tool attempts. Extensions are arbitrary code running with the user's full permissions, so the gate is only as trustworthy as the generated extension itself ([extensions.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/extensions.md)).
- **Setup cost for the user**: place one generated `.ts` file (or a small package) in `~/.pi/agent/extensions/` (global) or `.pi/extensions/` (project, requires granting project trust), or add it to the `extensions` setting; `/reload` picks it up without a rebuild ([extensions.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/extensions.md)). Distributable as a Pi package via npm or git with `pi install` ([cli.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/cli.md)). `agent-perms` would generate TypeScript per project — more moving parts than a declarative config, but no compilation and no extra runtime beyond Node.
- **Failure modes**: the extension not being loaded at all — `-ne`/`--no-extensions` disables discovered and configured extensions for a run ([cli.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/cli.md)); project-local enforcement disappears when project trust is declined (conversely: untrusted checkouts cannot inject it, which is a safety property [security.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/security.md)); a stale copy keeps running until `/reload` after regeneration; API drift between Pi versions (the event/handler API is documented but versioned with `main`); a crash or bug in the gate silently removes enforcement — the docs' "fail closed" advice is guidance for extension authors, not a guarantee. Prompt-based gating must never block on user input in non-interactive modes (`ctx.hasUI`), or every print/JSON/RPC run hangs.

### (b) A command wrapper around the shell Pi runs

Pi starts a separate non-interactive shell process for each bash command, "normally invokes Bash with `bash -c`", and both the model's `bash` tool and user-entered `!`/`!!` commands go through the same resolved executable ([shell-aliases.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/shell-aliases.md)). Two documented settings make the shell pluggable: `shellPath` (point Pi at a different executable) and `shellCommandPrefix` (a string prepended to every shell command, joined with a newline) ([settings.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/settings.md), [shell-aliases.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/shell-aliases.md)). A third, extension-based variant exists: the official `bash-spawn-hook.ts` example rebuilds the bash tool with `createBashTool(cwd, { spawnHook: ... })`, adjusting `command`, `cwd`, and `env` before execution ([bash-spawn-hook.ts](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/examples/extensions/bash-spawn-hook.ts)); a Gondolin example extension similarly "overrides `read`, `write`, `edit`, `bash`, `grep`, `find`, and `ls`" to route them into a VM ([containerization.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/containerization.md)) — those variants are really (a) with a wrapper inside.

- **Could enforce** (`shellPath` variant): (a) `[bash]` allow/deny command-prefix lists — the wrapper is the shell: it receives the full command (Pi invokes `bash -c <command>`, [shell-aliases.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/shell-aliases.md)), can match prefixes, deny (exit non-zero with the deny reason as the command's output) or delegate to real bash. Coverage is exactly the same as the extension gate's bash coverage: model `bash` calls and `!`/`!!` user commands; enforcement survives `-ne` since it is a setting, not an extension.
- **Could not enforce**: (b) `[autonomous]` extra denies — the wrapper receives no documented signal distinguishing interactive from unattended sessions (inspecting its own tty is not a documented Pi mechanism; not documented). (c) `[read]` tools + paths — `read`, `edit`, `write` never go through the shell, so read-path grants are entirely out of scope. The `shellCommandPrefix` sub-variant cannot veto anything: the prefix runs as setup *before* the requested command ("Pi joins the prefix and the requested command with a newline. The prefix runs again for every command", [shell-aliases.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/shell-aliases.md)) — it can restrict PATH, export variables, or define aliases, but the model's command on the next line executes regardless. On Windows the optional `powershell` tool uses PowerShell, not the configured Bash ([shell-aliases.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/shell-aliases.md)), so a bash wrapper does not cover it.
- **Setup cost for the user**: a wrapper executable on the machine plus one settings line (`shellPath`), or one prefix line (`shellCommandPrefix`) — the cheapest option, no TypeScript generation, works in both agent-dir and project `.pi/settings.json` (project layer applies on top of user layer; project files are trust-gated [configuration.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/configuration.md)).
- **Failure modes**: the wrapper must be a faithful bash replacement — Pi invokes it with `bash -c`, and any incompatibility breaks *all* tooling, not just denied commands (the docs stress Bash compatibility for aliases, [shell-aliases.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/shell-aliases.md)); the user (or another tool) can edit `settings.json` back; a user-installed extension that registers its own bash-like tool bypasses it ("An extension provides or replaces a shell tool | The operations implemented by that extension", [shell-aliases.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/shell-aliases.md)); same inherent text-matching limits as (a). Non-shell file tools are unconstrained.

### (c) Out-of-band isolation (for completeness)

Not an `agent-perms` target per se, but the officially documented answer to constraining Pi: run the whole process in Docker/Docker Sandboxes/OpenShell, or route the built-in tools through the Gondolin micro-VM extension; "tool-only isolation does not constrain the host Pi process or extension tools that do not use the isolated backend" ([containerization.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/containerization.md)). This bounds filesystem/network/credential access at OS granularity — it cannot express per-command-prefix or per-read-path rules, but it is the only mechanism the docs describe as a real security boundary ([security.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/security.md)).

## Validation without a model

A dedicated CLI command that validates or prints the effective `settings.json` (or a dry-run of it) is **not documented**. The documented partial mechanisms are:

- **JSON schemas (editor-side, not a CLI)**: "Add `"$schema": "https://pi.dev/schemas/settings.schema.json"` to `settings.json` for editor validation and completion." — [settings.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/settings.md). The schemas also live in the repository: `settings.schema.json`, `mcp.schema.json`, `models.schema.json`, `keybindings.schema.json`, `theme.schema.json` at https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent/schemas.
- **`pi mcp list [--json]`** — "Connect to every enabled server and print its state, tools, and errors; exit with `1` when a config entry is invalid or an enabled server is not connected" ([cli.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/cli.md)). This validates `mcp.json` entries (and server connectivity) without a model.
- **`pi config`** — does *not* validate settings; it only "Configure[s] which package resources load" ([cli.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/cli.md)).
- **`/reload`** — "Run `/reload` after manually changing settings, keybindings, instructions, or resources" ([configuration.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/configuration.md)); it re-reads config inside a running session, but is not a check/dry-run command.

For the candidate targets: a generated extension could register its own `/command` or CLI-side check via `pi.registerCommand()` (extensions can register commands and even CLI flags, [extensions.md](https://github.com/badlogic/pi-mono/blob/main/packages/coding-agent/docs/extensions.md)), but that is generated code, not a documented Pi validation feature; a `shellPath` wrapper has no documented validation entry point ("not documented").
