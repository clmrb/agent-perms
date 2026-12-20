/**
 * Canonical config loading, parsing and validation.
 *
 * The config file (default: permissions.toml in the current directory) is the only
 * hand-edited file. Targets resolve against `baseDir` (by default, the directory
 * containing the config file).
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseToml, TomlError, type TomlTable } from "./toml.ts";

/** Harness config file managed by `check` and `regen`. */
export interface Target {
  /** Path of the harness config file, relative to `baseDir`. */
  path: string;
  /** Whether `vibe --autonomous` denies (`[autonomous] deny`) apply to this target. */
  autonomous: boolean;
  /** Harness whose file format the target uses: `"vibe"` (TOML block) or `"agy"` (JSON settings). */
  harness: "vibe" | "agy";
}

/**
 * Pure canonical permissions policy shared across all harness formatters.
 *
 * Independent of filesystem paths and managed targets, so formatters can operate
 * on in-memory policies without touching disk.
 */
export interface PermissionsPolicy {
  /** Allowed bash command prefixes. */
  allow: string[];
  /** Denied bash command prefixes. */
  deny: string[];
  /** Additional bash command prefixes denied in autonomous sessions. */
  autonomousDeny: string[];
  /** Built-in read tool names that receive read path grants. */
  readTools: string[];
  /** Extra directories readable outside the working tree. */
  readPaths: string[];
}

/** Loaded and validated canonical configuration, including target resolution context. */
export interface Config extends PermissionsPolicy {
  /** Config path as given on the command line (or `"<memory>"` when parsed in memory). */
  path: string;
  /** Base directory used to resolve relative `[[target]]` paths. */
  baseDir: string;
  /** Harness config files managed by `check` and `regen`. */
  targets: Target[];
}

/** Options for in-memory config parsing via {@link parseConfig}. */
export interface ParseConfigOptions {
  /** Logical path label used in error messages and stored on `Config.path`. */
  path?: string;
  /** Base directory for resolving relative `[[target]]` paths. */
  baseDir?: string;
}

/** Error thrown when a canonical permissions config cannot be read, parsed, or validated. */
export class ConfigError extends Error {
  /**
   * Creates a new {@link ConfigError}.
   *
   * @param message Human-readable error description.
   */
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

/**
 * Parses and validates a canonical TOML configuration string in memory.
 *
 * @param tomlSource Raw TOML source text.
 * @param options Optional source path label and base directory for resolving targets.
 * @returns Validated {@link Config} object.
 */
export function parseConfig(tomlSource: string, options?: ParseConfigOptions): Config {
  const label = options?.path ?? "<memory>";
  let baseDir: string;
  if (options?.baseDir !== undefined) {
    baseDir = resolve(options.baseDir);
  } else if (options?.path !== undefined) {
    baseDir = dirname(resolve(options.path));
  } else {
    baseDir = process.cwd();
  }

  let data: TomlTable;
  try {
    data = parseToml(tomlSource);
  } catch (error) {
    if (error instanceof TomlError) throw new ConfigError(`${label}: ${error.message}`);
    throw error;
  }
  if (typeof data["bash"] !== "object" || data["bash"] === null || Array.isArray(data["bash"])) {
    throw new ConfigError(`${label}: missing [bash] table`);
  }
  const bash = asTable(data["bash"], `${label} [bash]`);
  const allow = stringArray(bash, "allow", `${label} [bash]`);
  const deny = stringArray(bash, "deny", `${label} [bash]`);

  let autonomousDeny: string[] = [];
  if (data["autonomous"] !== undefined) {
    const autonomous = asTable(data["autonomous"], `${label} [autonomous]`);
    autonomousDeny = stringArray(autonomous, "deny", `${label} [autonomous]`);
  }

  let readTools = ["read_file"];
  let readPaths: string[] = [];
  if (data["read"] !== undefined) {
    const read = asTable(data["read"], `${label} [read]`);
    if (read["tools"] !== undefined) {
      readTools = stringArray(read, "tools", `${label} [read]`);
    }
    readPaths = stringArray(read, "paths", `${label} [read]`);
  }

  const targets: Target[] = [];
  if (data["target"] !== undefined) {
    if (!Array.isArray(data["target"])) {
      throw new ConfigError(`${label}: [[target]] must be an array of tables`);
    }
    for (const row of data["target"]) {
      const table = asTable(row, `${label} [[target]]`);
      const targetPath = table["path"];
      if (typeof targetPath !== "string" || targetPath.length === 0) {
        throw new ConfigError(`${label}: each [[target]] needs a non-empty "path" string`);
      }
      const autonomous = table["autonomous"];
      if (autonomous !== undefined && typeof autonomous !== "boolean") {
        throw new ConfigError(`${label}: target "${targetPath}": "autonomous" must be a boolean`);
      }
      const harness = table["harness"] ?? "vibe";
      if (harness !== "vibe" && harness !== "agy") {
        throw new ConfigError(
          `${label}: target "${targetPath}": "harness" must be "vibe" or "agy"`,
        );
      }
      targets.push({ path: targetPath, autonomous: autonomous === true, harness });
    }
  }

  return {
    path: label,
    baseDir,
    allow,
    deny,
    autonomousDeny,
    readTools,
    readPaths,
    targets,
  };
}

/**
 * Reads, parses, and validates a canonical `permissions.toml` file from disk.
 *
 * @param path Path to the canonical TOML file.
 * @param rootDir Optional root directory overriding `baseDir` for resolving `[[target]]` paths;
 *   defaults to the directory containing `path`.
 * @returns Validated {@link Config} object.
 */
export function loadConfig(path: string, rootDir?: string): Config {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new ConfigError(`cannot read config file: ${path}`);
  }
  return parseConfig(text, {
    path,
    baseDir: rootDir !== undefined ? resolve(rootDir) : dirname(resolve(path)),
  });
}
