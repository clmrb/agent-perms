/**
 * Programmatic entry point of agent-perms: one canonical `permissions.toml`
 * generates the permission configs of several AI coding agent harnesses
 * (Claude Code, Mistral Vibe) and checks they stay in sync.
 *
 * @example Check every target declared in permissions.toml
 * ```ts
 * import { main } from "@clmrb/agent-perms";
 *
 * const exitCode = main(["--config", "permissions.toml", "check"]);
 * ```
 *
 * @module
 */
import { claudeFragment } from "./claude.ts";
import { type Config, ConfigError, loadConfig } from "./config.ts";
import { checkTargets, regenTargets } from "./targets.ts";
import { vibeBlock } from "./vibe.ts";

const USAGE = `agent-perms: generate harness permission configs from one canonical file.

Usage:
  agent-perms --help                       print this help
  agent-perms [--config FILE] claude       print the "permissions" JSON fragment for a Claude Code
                                           settings file (Bash(cmd), Bash(cmd:*), Read grants)
  agent-perms [--config FILE] vibe [--autonomous]
                                           print the [tools.bash] TOML block for a Mistral Vibe
                                           config (--autonomous adds the [autonomous] deny list)
  agent-perms [--config FILE] regen        rewrite the generated block in every target declared
                                           in the config
  agent-perms [--config FILE] check        verify every target is in sync with the config;
                                           exit 1 when a target is stale

The config defaults to permissions.toml in the current directory. Targets are
declared in the config as [[target]] tables: path (relative to the config file)
and autonomous (boolean).`;

/**
 * Runs one agent-perms command, exactly as the `agent-perms` CLI does, and
 * returns its exit code instead of exiting the process.
 *
 * Commands: `claude`, `vibe [--autonomous]`, `regen`, `check`; `--config FILE`
 * selects the canonical file (default `permissions.toml` in the current
 * directory), `--help` prints the usage. Output goes to stdout, errors to stderr.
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
    args.push(arg);
  }
  const command = args[0];
  if (command === undefined) {
    console.error(USAGE);
    return 2;
  }
  const knownFlags = command === "vibe" ? ["--autonomous"] : [];
  const unknown = args.slice(1).filter((arg) => arg.startsWith("-") && !knownFlags.includes(arg));
  if (
    unknown.length > 0 ||
    (command !== "claude" && command !== "vibe" && command !== "regen" && command !== "check")
  ) {
    console.error(USAGE);
    return 2;
  }
  let config: Config;
  try {
    config = loadConfig(configPath);
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      return 2;
    }
    throw error;
  }
  if (command === "claude") {
    process.stdout.write(claudeFragment(config));
    return 0;
  }
  if (command === "vibe") {
    const autonomous = args.includes("--autonomous");
    process.stdout.write(vibeBlock(config, autonomous));
    return 0;
  }
  if (command === "regen") {
    for (const path of regenTargets(config)) {
      console.log(`regenerated: ${path}`);
    }
    return 0;
  }
  const { stale } = checkTargets(config);
  if (stale.length > 0) {
    console.log(`Stale generated blocks (edit ${configPath}, then \`agent-perms regen\`):`);
    for (const path of stale) {
      console.log(`  ${path}`);
    }
    return 1;
  }
  console.log(`Generated blocks in sync with ${configPath}`);
  return 0;
}
