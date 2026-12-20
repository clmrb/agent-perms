/**
 * Target handling: `regen` rewrites the generated block in every target declared
 * in the config, `check` verifies semantically that each target matches the
 * canonical config (parsed and compared as sets, so reformatting a target does
 * not fail the check).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { agyPermissions, mergeAgySettings, sameAgyPermissions } from "./agy.ts";
import { type Config, ConfigError, type PermissionsPolicy, type Target } from "./config.ts";
import { parseToml, TomlError, type TomlTable } from "./toml.ts";
import { MARK_BEGIN, MARK_END, vibeBlock, vibeDeny, vibeReadGrant } from "./vibe.ts";

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Replaces the generated block between markers, or appends the block when absent.
 *
 * @param text Existing file contents.
 * @param block Newly generated marker-delimited block.
 * @returns Updated file contents.
 */
export function replaceBlock(text: string, block: string): string {
  const pattern = new RegExp(
    `${escapeRegex(`# ${MARK_BEGIN}`)}.*\\n(?:.*\\n)*?${escapeRegex(`# ${MARK_END}`)}\\n?`,
  );
  if (pattern.test(text)) {
    // Replacement function: `$` has a special meaning in replacement strings.
    return text.replace(pattern, () => block);
  }
  const trimmed = text.replace(/\n+$/, "");
  return trimmed ? `${trimmed}\n\n${block}` : block;
}

function sortedUnique(values: string[]): string[] {
  return [...new Set(values)].sort();
}

function expectedTools(config: PermissionsPolicy, autonomous: boolean): Record<string, unknown> {
  const expected: Record<string, unknown> = {
    permission: "ask",
    allowlist: sortedUnique(config.allow),
    denylist: sortedUnique(vibeDeny(config, autonomous)),
  };
  const grants = sortedUnique(config.readPaths.map(vibeReadGrant));
  for (const tool of config.readTools) {
    expected[tool] = grants;
  }
  return expected;
}

// Returns null when the target cannot be parsed (or does not exist): stale.
function actualTools(path: string, readTools: string[]): Record<string, unknown> | null {
  let data: TomlTable;
  try {
    data = parseToml(readFileSync(path, "utf8"));
  } catch (error) {
    if (error instanceof TomlError || (error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }
  const tools = data["tools"];
  if (tools === undefined) return {};
  if (typeof tools !== "object" || Array.isArray(tools)) return null;
  const table = asTable(tools);
  const bash = table["bash"];
  const bashTable = bash === undefined ? {} : asTable(bash);
  const actual: Record<string, unknown> = {
    permission: bashTable["permission"],
    allowlist: stringList(bashTable, "allowlist"),
    denylist: stringList(bashTable, "denylist"),
  };
  for (const tool of readTools) {
    const section = table[tool];
    actual[tool] = stringList(section === undefined ? {} : asTable(section), "allowlist");
  }
  return actual;
}

function asTable(value: unknown): TomlTable {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  return value as TomlTable;
}

// Sorted unique string list, or the raw value when malformed (fails the compare).
function stringList(table: TomlTable, key: string): unknown {
  const value = table[key];
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) return value;
  return sortedUnique(value as string[]);
}

/** Result of checking all declared targets against a canonical configuration. */
export interface CheckResult {
  /** Target paths (as declared) out of sync, unparsable, or missing. */
  stale: string[];
}

/**
 * Verifies semantically whether a single Mistral Vibe target file matches the policy.
 *
 * @param filePath Absolute or relative path to the target TOML file.
 * @param config Canonical permissions policy.
 * @param autonomous Whether `[autonomous] deny` applies to this target.
 * @returns `true` when the target is in sync, `false` when stale, missing, or unparsable.
 */
export function checkVibeTarget(
  filePath: string,
  config: PermissionsPolicy,
  autonomous: boolean,
): boolean {
  const actual = actualTools(filePath, config.readTools);
  if (actual === null) return false;
  return JSON.stringify(actual) === JSON.stringify(expectedTools(config, autonomous));
}

/**
 * Rewrites the generated block in a single Mistral Vibe target file, creating parent
 * directories as needed and preserving surrounding user content.
 *
 * @param filePath Absolute or relative path to the target TOML file.
 * @param config Canonical permissions policy.
 * @param autonomous Whether `[autonomous] deny` applies to this target.
 */
export function regenVibeTarget(
  filePath: string,
  config: PermissionsPolicy,
  autonomous: boolean,
): void {
  mkdirSync(dirname(filePath), { recursive: true });
  const text = existsSync(filePath) ? readFileSync(filePath, "utf8") : "";
  writeFileSync(filePath, replaceBlock(text, vibeBlock(config, autonomous)));
}

/**
 * Verifies semantically that every target declared in `config` matches the policy.
 *
 * @param config Loaded canonical configuration.
 * @returns Check result containing any stale target paths.
 */
export function checkTargets(config: Config): CheckResult {
  const stale: string[] = [];
  for (const target of config.targets) {
    if (!targetInSync(target, config)) {
      stale.push(target.path);
    }
  }
  return { stale };
}

/**
 * Rewrites the generated block of every target declared in `config`.
 *
 * @param config Loaded canonical configuration.
 * @returns Target paths (as declared) that were regenerated.
 */
export function regenTargets(config: Config): string[] {
  const regenerated: string[] = [];
  for (const target of config.targets) {
    regenDeclaredTarget(target, config);
    regenerated.push(target.path);
  }
  return regenerated;
}

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Verifies semantically whether an agy settings file matches the policy: it must be a
 * JSON object whose `permissions` key holds the expected rules (other keys are ignored).
 *
 * @param filePath Path to the agy settings file.
 * @param config Canonical permissions policy.
 * @param autonomous Whether the `[autonomous] deny` entries apply to this file.
 * @returns `true` when in sync, `false` when stale, missing, or unparsable.
 */
export function checkAgyTarget(
  filePath: string,
  config: PermissionsPolicy,
  autonomous: boolean,
): boolean {
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    if (error instanceof SyntaxError || (error as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw error;
  }
  if (!isJsonObject(data)) return false;
  return sameAgyPermissions(data["permissions"], agyPermissions(config, autonomous));
}

/**
 * Rewrites the `permissions` key of an agy settings file, creating the file when missing
 * and keeping every other key. A file that is not a JSON object is refused, not overwritten.
 *
 * @param filePath Path to the agy settings file.
 * @param config Canonical permissions policy.
 * @param autonomous Whether the `[autonomous] deny` entries apply to this file.
 * @throws ConfigError when the existing file is not a JSON object, or the config cannot be expressed.
 */
export function regenAgyTarget(
  filePath: string,
  config: PermissionsPolicy,
  autonomous: boolean,
): void {
  let existing: Record<string, unknown> = {};
  if (existsSync(filePath)) {
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(filePath, "utf8"));
    } catch {
      throw new ConfigError(`${filePath}: not valid JSON, refusing to overwrite it`);
    }
    if (!isJsonObject(data)) {
      throw new ConfigError(`${filePath}: not a JSON object, refusing to overwrite it`);
    }
    existing = data;
  }
  const text = mergeAgySettings(existing, config, autonomous);
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, text);
}

// Dispatches a declared target to the formatter of its harness.
function targetInSync(target: Target, config: Config): boolean {
  const path = resolve(config.baseDir, target.path);
  if (target.harness === "agy") return checkAgyTarget(path, config, target.autonomous);
  return checkVibeTarget(path, config, target.autonomous);
}

function regenDeclaredTarget(target: Target, config: Config): void {
  const path = resolve(config.baseDir, target.path);
  if (target.harness === "agy") {
    regenAgyTarget(path, config, target.autonomous);
  } else {
    regenVibeTarget(path, config, target.autonomous);
  }
}
