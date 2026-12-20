/**
 * Object-oriented entry point representing a validated canonical permissions
 * policy with formatting, target checking, and regeneration methods.
 */
import {
  type Config,
  ConfigError,
  loadConfig,
  type ParseConfigOptions,
  parseConfig,
  type Target,
} from "./config.ts";
import {
  FORMATTERS,
  type FormatOptions,
  type FormatterName,
  type TargetFormatter,
} from "./formatters.ts";
import { type CheckResult, checkTargets, regenTargets } from "./targets.ts";
import { vibeDeny } from "./vibe.ts";

/**
 * Validated canonical permissions policy loaded from a `permissions.toml` file
 * or parsed from TOML source in memory.
 *
 * Implements {@link Config} so instances work seamlessly with both the
 * object-oriented methods (`format`, `effectiveDeny`, `check`, `regen`) and the
 * standalone functional helpers (`claudeFragment`, `vibeBlock`, `checkTargets`,
 * `regenTargets`).
 */
export class AgentPerms implements Config {
  /** Config path as given on the command line (or `"<memory>"` when parsed in memory). */
  readonly path: string;
  /** Base directory used to resolve relative `[[target]]` paths. */
  readonly baseDir: string;
  /** Allowed bash command prefixes. */
  readonly allow: string[];
  /** Denied bash command prefixes. */
  readonly deny: string[];
  /** Additional bash command prefixes denied in autonomous sessions. */
  readonly autonomousDeny: string[];
  /** Built-in read tool names that receive read path grants. */
  readonly readTools: string[];
  /** Extra directories readable outside the working tree. */
  readonly readPaths: string[];
  /** Harness config files managed by `check` and `regen`. */
  readonly targets: Target[];

  /**
   * Creates an {@link AgentPerms} instance from a validated {@link Config}.
   *
   * @param config Validated configuration object.
   */
  constructor(config: Config) {
    this.path = config.path;
    this.baseDir = config.baseDir;
    this.allow = [...config.allow];
    this.deny = [...config.deny];
    this.autonomousDeny = [...config.autonomousDeny];
    this.readTools = [...config.readTools];
    this.readPaths = [...config.readPaths];
    this.targets = config.targets.map((target) => ({ ...target }));
  }

  /**
   * Loads and validates a canonical `permissions.toml` file from disk.
   *
   * @param configPath Path to the canonical TOML file.
   * @param rootDir Optional root directory overriding `baseDir` for resolving `[[target]]` paths;
   *   defaults to the directory containing `configPath`.
   * @returns Validated {@link AgentPerms} instance.
   */
  static fromFile(configPath: string, rootDir?: string): AgentPerms {
    return new AgentPerms(loadConfig(configPath, rootDir));
  }

  /**
   * Parses and validates a canonical TOML configuration string in memory.
   *
   * @param tomlSource Raw TOML source text.
   * @param options Optional source path label and base directory for resolving targets.
   * @returns Validated {@link AgentPerms} instance.
   */
  static parse(tomlSource: string, options?: ParseConfigOptions): AgentPerms {
    return new AgentPerms(parseConfig(tomlSource, options));
  }

  /**
   * Computes the effective bash denylist, deduplicated in declaration order.
   * When `autonomous` is `true`, `[autonomous] deny` entries are appended after `[bash] deny`.
   *
   * @param autonomous Whether to include autonomous denies (defaults to `false`).
   * @returns Deduplicated array of denied command prefixes.
   */
  effectiveDeny(autonomous?: boolean): string[] {
    return vibeDeny(this, autonomous === true);
  }

  /**
   * Renders this permissions policy for a built-in harness or custom {@link TargetFormatter}.
   *
   * @param target Built-in formatter name (`"claude"`, `"vibe"` or `"agy"`) or a custom formatter instance.
   * @param options Formatting options (such as `{ autonomous: true }`).
   * @returns Formatted harness permission configuration.
   */
  format(target: FormatterName | TargetFormatter, options?: FormatOptions): string {
    const formatter = typeof target === "string" ? FORMATTERS[target] : target;
    if (formatter === undefined) {
      throw new ConfigError(`unknown formatter: ${String(target)}`);
    }
    return formatter.format(this, options);
  }

  /**
   * Verifies semantically that every declared `[[target]]` file is in sync with this policy.
   *
   * @returns Check result listing any stale, missing, or unparsable target paths.
   */
  check(): CheckResult {
    return checkTargets(this);
  }

  /**
   * Rewrites the generated block in every declared `[[target]]` file, preserving
   * surrounding user content.
   *
   * @returns Target paths (as declared) that were regenerated.
   */
  regen(): string[] {
    return regenTargets(this);
  }
}
