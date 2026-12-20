/**
 * Antigravity CLI (`agy`) generator: renders the `permissions` object of an agy
 * settings file (`{"permissions": {"allow": [...], "deny": [...]}}`).
 *
 * Two uses, same shape:
 * - the global file `~/.gemini/antigravity-cli/settings.json` (paste the
 *   `permissions` key, keep the other keys);
 * - a generated session file passed by the launcher with `agy --settings <file>`
 *   (`--settings` is never saved back by agy). The autonomous variant adds the
 *   `[autonomous] deny` entries, which agy cannot scope to a kind of session.
 *
 * Rules agy cannot express are refused with a ConfigError instead of being
 * widened silently: a `regex:` prefix (agy reads it as a regular expression), a
 * bare or embedded wildcard, parentheses (they break the `action(target)` syntax),
 * relative read paths (agy's base directory is undocumented) and read paths
 * granted to a read tool other than `read_file`.
 */

import { unique } from "./claude.ts";
import { ConfigError, type PermissionsPolicy } from "./config.ts";

/** The `permissions` object of an agy settings file. */
export interface AgyPermissions {
  /** `action(target)` rules that run without asking. */
  allow: string[];
  /** `action(target)` rules always refused (deny wins over allow in agy). */
  deny: string[];
}

function refuse(where: string, value: string, reason: string): never {
  throw new ConfigError(`agy: ${where} "${value}" cannot be expressed: ${reason}`);
}

/**
 * Renders a canonical command prefix as an agy `command(prefix)` rule, refusing
 * the forms that would change its meaning.
 *
 * @param prefix Canonical command prefix (matched word by word by agy).
 * @param where Label of the config section, for the error message.
 * @returns `command(prefix)` rule.
 */
export function agyCommandRule(prefix: string, where: string): string {
  if (prefix.trim() === "" || prefix !== prefix.trim()) {
    refuse(where, prefix, "empty prefixes and surrounding blanks are ambiguous");
  }
  if (prefix.startsWith("regex:")) {
    refuse(where, prefix, "agy would read it as a regular expression");
  }
  if (prefix.includes("*")) {
    refuse(where, prefix, "a wildcard would widen the rule");
  }
  if (prefix.includes("(") || prefix.includes(")")) {
    refuse(where, prefix, "parentheses break the action(target) syntax");
  }
  return `command(${prefix})`;
}

/**
 * Renders a canonical read directory as an agy `read_file(dir)` rule.
 *
 * @param path Absolute directory path (trailing slashes are removed).
 * @returns `read_file(dir)` rule.
 */
export function agyReadGrant(path: string): string {
  const trimmed = path.length > 1 ? path.replace(/\/+$/, "") : path;
  if (!trimmed.startsWith("/")) {
    refuse("read path", path, "agy read paths must be absolute");
  }
  if (trimmed.includes("*") || trimmed.includes("(") || trimmed.includes(")")) {
    refuse("read path", path, "wildcards and parentheses are not allowed");
  }
  return `read_file(${trimmed})`;
}

/**
 * Computes the agy `permissions` object for a policy.
 *
 * @param config Canonical permissions policy.
 * @param autonomous Whether to append the `[autonomous] deny` entries.
 * @returns Allow and deny rules, deduplicated in declaration order.
 * @throws ConfigError when a rule cannot be expressed in agy.
 */
export function agyPermissions(config: PermissionsPolicy, autonomous: boolean): AgyPermissions {
  const allow = config.allow.map((prefix) => agyCommandRule(prefix, "[bash] allow"));
  if (config.readPaths.length > 0) {
    const onlyReadFile = config.readTools.length === 1 && config.readTools[0] === "read_file";
    if (!onlyReadFile) {
      refuse("read tools", config.readTools.join(", "), 'read paths need tools = ["read_file"]');
    }
    allow.push(...config.readPaths.map(agyReadGrant));
  }
  const denied = autonomous ? [...config.deny, ...config.autonomousDeny] : config.deny;
  return {
    allow: unique(allow),
    deny: unique(denied.map((prefix) => agyCommandRule(prefix, "deny"))),
  };
}

/**
 * Renders a complete agy settings file holding only the `permissions` key.
 *
 * @param config Canonical permissions policy.
 * @param autonomous Whether to append the `[autonomous] deny` entries.
 * @returns Pretty-printed JSON object ending with a trailing newline.
 */
export function agySettings(config: PermissionsPolicy, autonomous: boolean): string {
  return `${JSON.stringify({ permissions: agyPermissions(config, autonomous) }, null, 2)}\n`;
}

/**
 * Renders the global settings fragment (the interactive policy, no autonomous denies).
 *
 * @param config Canonical permissions policy.
 * @returns Same text as {@link agySettings} with `autonomous` false.
 */
export function agyFragment(config: PermissionsPolicy): string {
  return agySettings(config, false);
}

/**
 * Sets the `permissions` key of an existing settings object, keeping every other key
 * in place (agy keeps its own keys, such as trusted workspaces, in the same file).
 *
 * @param existing Parsed settings object read from the target file (or `{}`).
 * @param config Canonical permissions policy.
 * @param autonomous Whether to append the `[autonomous] deny` entries.
 * @returns Pretty-printed JSON object ending with a trailing newline.
 */
export function mergeAgySettings(
  existing: Record<string, unknown>,
  config: PermissionsPolicy,
  autonomous: boolean,
): string {
  const merged = { ...existing, permissions: agyPermissions(config, autonomous) };
  return `${JSON.stringify(merged, null, 2)}\n`;
}

function sortedUnique(values: unknown[]): string[] | null {
  if (values.some((value) => typeof value !== "string")) return null;
  return [...new Set(values as string[])].sort();
}

/**
 * Compares the `permissions` value found in a target file with the expected policy,
 * as sets: order and formatting do not matter, extra or missing keys do.
 *
 * @param actual Value of the `permissions` key read from the target file.
 * @param expected Expected agy permissions object.
 * @returns `true` when both hold the same allow and deny rules.
 */
export function sameAgyPermissions(actual: unknown, expected: AgyPermissions): boolean {
  if (typeof actual !== "object" || actual === null || Array.isArray(actual)) return false;
  const keys = Object.keys(actual).sort();
  if (keys.length !== 2 || keys[0] !== "allow" || keys[1] !== "deny") return false;
  const record = actual as Record<string, unknown>;
  const allow = Array.isArray(record["allow"]) ? sortedUnique(record["allow"]) : null;
  const deny = Array.isArray(record["deny"]) ? sortedUnique(record["deny"]) : null;
  if (allow === null || deny === null) return false;
  return (
    JSON.stringify(allow) === JSON.stringify([...new Set(expected.allow)].sort()) &&
    JSON.stringify(deny) === JSON.stringify([...new Set(expected.deny)].sort())
  );
}
