/**
 * Command dispatch: claude | vibe [--autonomous] | regen | check.
 * Exit codes: 0 ok (and --help), 1 stale target (check), 2 usage or config error.
 */
import { claudeFragment } from "./claude.ts";
import { ConfigError, loadConfig } from "./config.ts";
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
  const unknown =
    args.slice(1).filter((arg) => arg.startsWith("-") && !knownFlags.includes(arg));
  if (
    unknown.length > 0 ||
    (command !== "claude" && command !== "vibe" && command !== "regen" && command !== "check")
  ) {
    console.error(USAGE);
    return 2;
  }
  let config;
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
    console.log(
      `Stale generated blocks (edit ${configPath}, then \`agent-perms regen\`):`,
    );
    for (const path of stale) {
      console.log(`  ${path}`);
    }
    return 1;
  }
  console.log(`Generated blocks in sync with ${configPath}`);
  return 0;
}
