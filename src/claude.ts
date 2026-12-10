/**
 * Claude Code generator: prints the "permissions" JSON fragment to paste into a
 * Claude Code settings file (allow rules Bash(cmd), Bash(cmd:*), read grants
 * Read(path/**); deny rules Bash(cmd:*)).
 * JSON.stringify quoting is valid TOML basic-string quoting, so `quote` is
 * shared with the Vibe generator.
 */
import type { Config } from "./config.ts";

export function quote(value: string): string {
  return JSON.stringify(value);
}

export function claudeReadGrant(path: string): string {
  const absolute = path.startsWith("/") ? path : `/${path}`;
  return `Read(${absolute}/**)`;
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
  return `${JSON.stringify({ permissions: { allow, deny } }, null, 2)}\n`;
}
