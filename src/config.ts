/**
 * Canonical config loading and validation.
 *
 * The config file (default: permissions.toml in the current directory) is the only
 * hand-edited file. Targets are paths relative to the directory containing it.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseToml, TomlError, type TomlTable } from "./toml.ts";

export interface Target {
  /** Path of the harness config file, relative to the config file directory. */
  path: string;
  /** Whether `vibe --autonomous` denies ([autonomous] deny) apply to this target. */
  autonomous: boolean;
}

export interface Config {
  /** Config path as given on the command line (for messages). */
  path: string;
  /** Directory containing the config file; target paths resolve against it. */
  baseDir: string;
  allow: string[];
  deny: string[];
  autonomousDeny: string[];
  readTools: string[];
  readPaths: string[];
  targets: Target[];
}

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

function asTable(value: unknown, where: string): TomlTable {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ConfigError(`${where}: expected a table`);
  }
  return value as TomlTable;
}

function stringArray(table: TomlTable, key: string, where: string): string[] {
  const value = table[key];
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    throw new ConfigError(`${where}: "${key}" must be an array of strings`);
  }
  return value as string[];
}

export function loadConfig(path: string): Config {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new ConfigError(`cannot read config file: ${path}`);
  }
  let data: TomlTable;
  try {
    data = parseToml(text);
  } catch (error) {
    if (error instanceof TomlError) throw new ConfigError(`${path}: ${error.message}`);
    throw error;
  }
  if (typeof data["bash"] !== "object" || data["bash"] === null || Array.isArray(data["bash"])) {
    throw new ConfigError(`${path}: missing [bash] table`);
  }
  const bash = asTable(data["bash"], `${path} [bash]`);
  const allow = stringArray(bash, "allow", `${path} [bash]`);
  const deny = stringArray(bash, "deny", `${path} [bash]`);

  let autonomousDeny: string[] = [];
  if (data["autonomous"] !== undefined) {
    const autonomous = asTable(data["autonomous"], `${path} [autonomous]`);
    autonomousDeny = stringArray(autonomous, "deny", `${path} [autonomous]`);
  }

  let readTools = ["read_file"];
  let readPaths: string[] = [];
  if (data["read"] !== undefined) {
    const read = asTable(data["read"], `${path} [read]`);
    if (read["tools"] !== undefined) {
      readTools = stringArray(read, "tools", `${path} [read]`);
    }
    readPaths = stringArray(read, "paths", `${path} [read]`);
  }

  const targets: Target[] = [];
  if (data["target"] !== undefined) {
    if (!Array.isArray(data["target"])) {
      throw new ConfigError(`${path}: [[target]] must be an array of tables`);
    }
    for (const row of data["target"]) {
      const table = asTable(row, `${path} [[target]]`);
      const targetPath = table["path"];
      if (typeof targetPath !== "string" || targetPath.length === 0) {
        throw new ConfigError(`${path}: each [[target]] needs a non-empty "path" string`);
      }
      const autonomous = table["autonomous"];
      if (autonomous !== undefined && typeof autonomous !== "boolean") {
        throw new ConfigError(`${path}: target "${targetPath}": "autonomous" must be a boolean`);
      }
      targets.push({ path: targetPath, autonomous: autonomous === true });
    }
  }

  return {
    path,
    baseDir: dirname(resolve(path)),
    allow,
    deny,
    autonomousDeny,
    readTools,
    readPaths,
    targets,
  };
}
