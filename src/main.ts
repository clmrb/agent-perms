/**
 * Programmatic entry point of agent-perms: one canonical `permissions.toml`
 * generates the permission configs of several AI coding agent harnesses
 * (Claude Code, Mistral Vibe) and checks they stay in sync.
 *
 * @example Load a policy and format or verify targets
 * ```ts
 * import { AgentPerms } from "@e8g/agent-perms";
 *
 * const perms = AgentPerms.fromFile("permissions.toml");
 * console.log(perms.format("claude"));
 * console.log(perms.check().stale);
 * ```
 *
 * @example Run the CLI entry point programmatically
 * ```ts
 * import { main } from "@e8g/agent-perms";
 *
 * const exitCode = main(["--config", "permissions.toml", "check"]);
 * ```
 *
 * @module
 */
import { AgentPerms } from "./agent-perms.ts";
import { ConfigError } from "./config.ts";

export { AgentPerms } from "./agent-perms.ts";
export {
  type AgyPermissions,
  agyCommandRule,
  agyFragment,
  agyPermissions,
  agyReadGrant,
  agySettings,
  mergeAgySettings,
  sameAgyPermissions,
} from "./agy.ts";
export { claudeFragment, claudeReadGrant } from "./claude.ts";
export {
  type Config,
  ConfigError,
  loadConfig,
  type ParseConfigOptions,
  type PermissionsPolicy,
  parseConfig,
  type Target,
} from "./config.ts";
export {
  AgyFormatter,
  ClaudeFormatter,
  FORMATTERS,
  type FormatOptions,
  type FormatterName,
  type TargetFormatter,
  VibeFormatter,
} from "./formatters.ts";

import { sign } from "./sign.ts";

export { type CheckResult, checkTargets, regenTargets, replaceBlock } from "./targets.ts";
export { MARK_BEGIN, MARK_END, vibeBlock, vibeDeny, vibeReadGrant } from "./vibe.ts";

const USAGE = `agent-perms: generate harness permission configs from one canonical file.

Usage:
  agent-perms --help                       print this help
  agent-perms [--config FILE] [--root DIR] claude
                                           print the "permissions" JSON fragment for a Claude Code
                                           settings file (Bash(cmd), Bash(cmd:*), Read grants)
  agent-perms [--config FILE] [--root DIR] vibe [--autonomous]
                                           print the [tools.bash] TOML block for a Mistral Vibe
                                           config (--autonomous adds the [autonomous] deny list)
  agent-perms [--config FILE] [--root DIR] agy [--autonomous]
                                           print the permissions JSON object of an Antigravity CLI
                                           settings file (--autonomous adds the [autonomous] denies)
  agent-perms [--config FILE] [--root DIR] regen
                                           rewrite the generated block in every target declared
                                           in the config
  agent-perms [--config FILE] [--root DIR] check
                                           verify every target is in sync with the config;
                                           exit 1 when a target is stale

The config defaults to permissions.toml in the current directory. Targets are
declared in the config as [[target]] tables: path (relative to --root when set,
otherwise relative to the config file) and autonomous (boolean).`;

/**
 * Runs one agent-perms command, exactly as the `agent-perms` CLI does, and
 * returns its exit code instead of exiting the process.
 *
 * Commands: `claude`, `vibe [--autonomous]`, `regen`, `check`; `--config FILE`
 * selects the canonical file (default `permissions.toml` in the current
 * directory), `--root DIR` overrides the base directory for resolving
 * `[[target]]` paths, and `--help` prints the usage. Output goes to stdout,
 * errors to stderr.
 *
 * @param argv Command-line arguments, without the runtime and script paths.
 * @returns 0 on success (and for `--help`), 1 when `check` finds a stale
 * target, 2 on a usage or configuration error.
 */
export function main(argv: string[]): number {
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(USAGE);
    return 0;
  }
  let configPath = "permissions.toml";
  let rootDir: string | undefined;
  const args: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--config") {
      const next = argv[i + 1];
      if (next === undefined) {
        console.error(USAGE);
        return 2;
      }
      configPath = next;
      i++;
      continue;
    }
    if (arg === "--root") {
      const next = argv[i + 1];
      if (next === undefined) {
        console.error(USAGE);
        return 2;
      }
      rootDir = next;
      i++;
      continue;
    }
    args.push(arg);
  }
  const command = args[0];
  if (command === undefined) {
    console.error(USAGE);
    return 2;
  }
  const knownFlags = command === "vibe" || command === "agy" ? ["--autonomous"] : [];
  const unknown = args.slice(1).filter((arg) => arg.startsWith("-") && !knownFlags.includes(arg));
  if (
    unknown.length > 0 ||
    (command !== "claude" &&
      command !== "vibe" &&
      command !== "agy" &&
      command !== "regen" &&
      command !== "check")
  ) {
    console.error(USAGE);
    return 2;
  }
  let perms: AgentPerms;
  try {
    perms = AgentPerms.fromFile(configPath, rootDir);
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      return 2;
    }
    throw error;
  }
  try {
    return dispatch(perms, command, args, configPath);
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      return 2;
    }
    throw error;
  }
}

function dispatch(perms: AgentPerms, command: string, args: string[], configPath: string): number {
  if (command === "agy") {
    process.stdout.write(perms.format("agy", { autonomous: args.includes("--autonomous") }));
    return 0;
  }
  if (command === "claude") {
    process.stdout.write(perms.format("claude"));
    return 0;
  }
  if (command === "vibe") {
    const autonomous = args.includes("--autonomous");
    process.stdout.write(perms.format("vibe", { autonomous }));
    return 0;
  }
  if (command === "regen") {
    for (const path of perms.regen()) {
      console.log(`regenerated: ${path}`);
    }
    return 0;
  }
  const { stale } = perms.check();
  if (stale.length > 0) {
    console.log(
      `${sign(false)}Stale generated blocks (edit ${configPath}, then \`agent-perms regen\`):`,
    );
    for (const path of stale) {
      console.log(`  ${path}`);
    }
    return 1;
  }
  console.log(`${sign(true)}Generated blocks in sync with ${configPath}`);
  return 0;
}
