/**
 * Claude Code generator: prints the "permissions" JSON fragment to paste into a
 * Claude Code settings file (allow rules Bash(cmd), Bash(cmd:*), read grants
 * Read(path/**); deny rules Bash(cmd:*)).
 * Claude Code path rules: "//abs" is an absolute path, "~/x" is relative to the
 * home directory, "/x" is relative to the settings file, "./x" to the cwd.
 * JSON.stringify quoting is valid TOML basic-string quoting, so `quote` is
 * shared with the Vibe generator.
 */
import type { Config } from "./config.ts";

export function quote(value: string): string {
  return JSON.stringify(value);
}

export function claudeReadGrant(path: string): string {
  const trimmed = path.length > 1 ? path.replace(/\/+$/, "") : path;
  let rule: string;
  if (trimmed.startsWith("/")) {
    rule = `/${trimmed}`;
  } else if (trimmed === "~" || trimmed.startsWith("~/") || trimmed.startsWith("./")) {
    rule = trimmed;
  } else {
    rule = `./${trimmed}`;
  }
  return `Read(${rule}/**)`;
}

/** Keeps the first occurrence of each value, in order. */
export function unique(values: string[]): string[] {
  return [...new Set(values)];
}

export function claudeFragment(config: Config): string {
  const allow: string[] = [];
  for (const command of config.allow) {
    allow.push(`Bash(${command})`, `Bash(${command}:*)`);
  }
  for (const path of config.readPaths) {
    allow.push(claudeReadGrant(path));
  }
  const deny = config.deny.map((command) => `Bash(${command}:*)`);
  return `${JSON.stringify({ permissions: { allow: unique(allow), deny: unique(deny) } }, null, 2)}\n`;
}
