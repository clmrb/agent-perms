/**
 * Harness permission formatters: defines the {@link TargetFormatter} contract and
 * the built-in {@link ClaudeFormatter} and {@link VibeFormatter} implementations.
 *
 * New harnesses (such as Codex, OpenCode, pi, or Antigravity) can implement
 * {@link TargetFormatter} and be passed directly to `AgentPerms.format()` without
 * modifying the core.
 */
import { agySettings } from "./agy.ts";
import { claudeFragment, claudeReadGrant } from "./claude.ts";
import type { PermissionsPolicy } from "./config.ts";
import { checkAgyTarget, checkVibeTarget, regenAgyTarget, regenVibeTarget } from "./targets.ts";
import { MARK_BEGIN, MARK_END, vibeBlock, vibeDeny, vibeReadGrant } from "./vibe.ts";

/** Built-in formatter names supported out of the box. */
export type FormatterName = "claude" | "vibe" | "agy";

/** Options passed to {@link TargetFormatter.format} and target helpers. */
export interface FormatOptions {
  /** When `true`, include `[autonomous] deny` entries for unattended sessions. */
  autonomous?: boolean;
}

/**
 * Contract for a harness permission formatter.
 *
 * Implement this interface to add support for another AI coding harness
 * without modifying the core.
 */
export interface TargetFormatter {
  /** Unique harness identifier (e.g. `"claude"`, `"vibe"`). */
  readonly name: string;
  /**
   * Renders the harness-specific permission configuration from a policy.
   *
   * @param config Canonical permissions policy to render.
   * @param options Formatting options (such as autonomous mode).
   * @returns Formatted configuration text.
   */
  format(config: PermissionsPolicy, options?: FormatOptions): string;
  /**
   * Optional helper verifying whether a target file on disk is in sync with the
   * canonical policy. Returns `true` when in sync, `false` when stale.
   */
  checkTarget?(filePath: string, config: PermissionsPolicy, options?: FormatOptions): boolean;
  /**
   * Optional helper rewriting the generated section of a target file on disk
   * while preserving surrounding user content.
   */
  regenTarget?(filePath: string, config: PermissionsPolicy, options?: FormatOptions): void;
}

/** Formatter for Claude Code `"permissions"` JSON settings fragments. */
export class ClaudeFormatter implements TargetFormatter {
  /** Harness identifier (`"claude"`). */
  readonly name: FormatterName = "claude";

  /**
   * Renders the `"permissions"` JSON fragment for a Claude Code settings file.
   *
   * @param config Canonical permissions policy.
   * @param _options Unused; Claude Code fragments never include `[autonomous] deny`.
   * @returns Pretty-printed JSON fragment ending with a trailing newline.
   */
  format(config: PermissionsPolicy, _options?: FormatOptions): string {
    return claudeFragment(config);
  }

  /**
   * Formats a directory path as a Claude Code recursive `Read(...)` grant rule.
   *
   * @param path Directory path to grant read access to.
   * @returns Claude Code `Read(...)` permission entry.
   */
  readGrant(path: string): string {
    return claudeReadGrant(path);
  }
}

/** Formatter for Mistral Vibe `[tools.bash]` TOML configuration blocks. */
export class VibeFormatter implements TargetFormatter {
  /** Harness identifier (`"vibe"`). */
  readonly name: FormatterName = "vibe";

  /**
   * Renders the marker-delimited `[tools.bash]` TOML block (and optional read-tool
   * allowlists) for a Mistral Vibe configuration file.
   *
   * @param config Canonical permissions policy.
   * @param options Formatting options; set `autonomous: true` to append `[autonomous] deny`.
   * @returns Generated TOML block ending with a trailing newline.
   */
  format(config: PermissionsPolicy, options?: FormatOptions): string {
    return vibeBlock(config, options?.autonomous === true);
  }

  /**
   * Computes the effective bash denylist for Mistral Vibe, deduplicated in order.
   *
   * @param config Canonical permissions policy.
   * @param autonomous Whether to include `[autonomous] deny` entries (defaults to `false`).
   * @returns Deduplicated array of denied command prefixes.
   */
  effectiveDeny(config: PermissionsPolicy, autonomous?: boolean): string[] {
    return vibeDeny(config, autonomous === true);
  }

  /**
   * Formats a directory path as a Mistral Vibe recursive read-grant entry.
   *
   * @param path Directory path to grant read access to.
   * @returns Vibe `vibe-path-read:directory_recursive:...` entry.
   */
  readGrant(path: string): string {
    return vibeReadGrant(path);
  }

  /**
   * Verifies semantically whether a Mistral Vibe target file matches the policy.
   *
   * @param filePath Path to the target TOML file.
   * @param config Canonical permissions policy.
   * @param options Formatting options (`autonomous`).
   * @returns `true` when in sync, `false` when stale, missing, or unparsable.
   */
  checkTarget(filePath: string, config: PermissionsPolicy, options?: FormatOptions): boolean {
    return checkVibeTarget(filePath, config, options?.autonomous === true);
  }

  /**
   * Rewrites the generated block in a Mistral Vibe target file while preserving
   * surrounding user content.
   *
   * @param filePath Path to the target TOML file.
   * @param config Canonical permissions policy.
   * @param options Formatting options (`autonomous`).
   */
  regenTarget(filePath: string, config: PermissionsPolicy, options?: FormatOptions): void {
    regenVibeTarget(filePath, config, options?.autonomous === true);
  }
}

/**
 * Formatter for Antigravity CLI (`agy`) settings files: the `permissions` object of an
 * agy settings file, with `[autonomous] deny` entries when `autonomous` is set.
 */
export class AgyFormatter implements TargetFormatter {
  /** Harness identifier (`"agy"`). */
  readonly name: FormatterName = "agy";

  /**
   * Renders the agy settings JSON object (only the `permissions` key).
   *
   * @param config Canonical permissions policy.
   * @param options Formatting options; `autonomous: true` appends `[autonomous] deny`.
   * @returns Pretty-printed JSON object ending with a trailing newline.
   * @throws ConfigError when a rule cannot be expressed in agy.
   */
  format(config: PermissionsPolicy, options?: FormatOptions): string {
    return agySettings(config, options?.autonomous === true);
  }

  /**
   * Verifies semantically whether an agy settings file matches the policy.
   *
   * @param filePath Path to the settings file.
   * @param config Canonical permissions policy.
   * @param options Formatting options (`autonomous`).
   * @returns `true` when in sync, `false` when stale, missing, or unparsable.
   */
  checkTarget(filePath: string, config: PermissionsPolicy, options?: FormatOptions): boolean {
    return checkAgyTarget(filePath, config, options?.autonomous === true);
  }

  /**
   * Rewrites the `permissions` key of an agy settings file, keeping its other keys.
   *
   * @param filePath Path to the settings file.
   * @param config Canonical permissions policy.
   * @param options Formatting options (`autonomous`).
   */
  regenTarget(filePath: string, config: PermissionsPolicy, options?: FormatOptions): void {
    regenAgyTarget(filePath, config, options?.autonomous === true);
  }
}

/** Registry of built-in target formatters keyed by harness name. */
export const FORMATTERS: Readonly<Record<FormatterName, TargetFormatter>> = Object.freeze({
  claude: new ClaudeFormatter(),
  vibe: new VibeFormatter(),
  agy: new AgyFormatter(),
});

export {
  claudeFragment,
  claudeReadGrant,
  MARK_BEGIN,
  MARK_END,
  vibeBlock,
  vibeDeny,
  vibeReadGrant,
};
