/**
 * Target handling: `regen` rewrites the generated block in every target declared
 * in the config, `check` verifies semantically that each target matches the
 * canonical config (parsed and compared as sets, so reformatting a target does
 * not fail the check).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { Config } from "./config.ts";
import { parseToml, TomlError, type TomlTable } from "./toml.ts";
import { MARK_BEGIN, MARK_END, vibeBlock, vibeDeny, vibeReadGrant } from "./vibe.ts";

function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Replace the generated block between markers, or append the block when absent. */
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

function expectedTools(config: Config, autonomous: boolean): Record<string, unknown> {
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

export interface CheckResult {
  /** Target paths (as declared) out of sync, unparsable or missing. */
  stale: string[];
}

export function checkTargets(config: Config): CheckResult {
  const stale: string[] = [];
  for (const target of config.targets) {
    const actual = actualTools(resolve(config.baseDir, target.path), config.readTools);
    if (
      actual === null ||
      JSON.stringify(actual) !== JSON.stringify(expectedTools(config, target.autonomous))
    ) {
      stale.push(target.path);
    }
  }
  return { stale };
}

/** Rewrite the generated block of every target; returns the regenerated paths. */
export function regenTargets(config: Config): string[] {
  const regenerated: string[] = [];
  for (const target of config.targets) {
    const absolute = resolve(config.baseDir, target.path);
    mkdirSync(dirname(absolute), { recursive: true });
    const text = existsSync(absolute) ? readFileSync(absolute, "utf8") : "";
    writeFileSync(absolute, replaceBlock(text, vibeBlock(config, target.autonomous)));
    regenerated.push(target.path);
  }
  return regenerated;
}
