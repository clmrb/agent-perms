import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import {
  AgentPerms,
  ClaudeFormatter,
  ConfigError,
  checkTargets,
  claudeFragment,
  claudeReadGrant,
  FORMATTERS,
  type FormatOptions,
  loadConfig,
  MARK_BEGIN,
  MARK_END,
  main,
  type PermissionsPolicy,
  regenTargets,
  replaceBlock,
  type TargetFormatter,
  VibeFormatter,
  vibeBlock,
  vibeDeny,
  vibeReadGrant,
} from "./main.ts";

const SAMPLE_TOML = `
[bash]
allow = ["ls", "git status", "ls"]
deny = ["sudo", "tmux"]

[autonomous]
deny = ["git push", "sudo", "git merge"]

[read]
tools = ["read_file"]
paths = ["/opt/reference", "docs"]

[[target]]
path = ".vibe/config.toml"
autonomous = false

[[target]]
path = ".vibe/agents/autonomous.toml"
autonomous = true
`;

function makeTempDir(prefix = "agent-perms-oo-"): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

test("AgentPerms.parse parses TOML purely in memory with defaults and options", () => {
  const perms = AgentPerms.parse(SAMPLE_TOML);
  assert.equal(perms.path, "<memory>");
  assert.equal(perms.baseDir, process.cwd());
  assert.deepEqual(perms.allow, ["ls", "git status", "ls"]);
  assert.deepEqual(perms.deny, ["sudo", "tmux"]);
  assert.deepEqual(perms.autonomousDeny, ["git push", "sudo", "git merge"]);
  assert.deepEqual(perms.readTools, ["read_file"]);
  assert.deepEqual(perms.readPaths, ["/opt/reference", "docs"]);
  assert.deepEqual(perms.targets, [
    { path: ".vibe/config.toml", autonomous: false, harness: "vibe" },
    { path: ".vibe/agents/autonomous.toml", autonomous: true, harness: "vibe" },
  ]);

  const withPath = AgentPerms.parse(SAMPLE_TOML, { path: "/tmp/conf/permissions.toml" });
  assert.equal(withPath.path, "/tmp/conf/permissions.toml");
  assert.equal(withPath.baseDir, resolve("/tmp/conf"));

  const withBase = AgentPerms.parse(SAMPLE_TOML, {
    path: "/tmp/conf/permissions.toml",
    baseDir: "/tmp/workspace",
  });
  assert.equal(withBase.path, "/tmp/conf/permissions.toml");
  assert.equal(withBase.baseDir, resolve("/tmp/workspace"));
});

test("AgentPerms.parse rejects invalid TOML and missing [bash] with ConfigError", () => {
  assert.throws(() => AgentPerms.parse("[other]\nx = 1\n"), ConfigError);
  assert.throws(() => AgentPerms.parse("bad = = toml"), ConfigError);
  assert.throws(
    () => AgentPerms.parse("[other]\nx = 1\n", { path: "inline.toml" }),
    /inline\.toml: missing \[bash\] table/,
  );
});

test("AgentPerms.effectiveDeny handles interactive and autonomous modes", () => {
  const perms = AgentPerms.parse(SAMPLE_TOML);
  assert.deepEqual(perms.effectiveDeny(), ["sudo", "tmux"]);
  assert.deepEqual(perms.effectiveDeny(false), ["sudo", "tmux"]);
  assert.deepEqual(perms.effectiveDeny(true), ["sudo", "tmux", "git push", "git merge"]);
});

test("ClaudeFormatter and VibeFormatter match legacy output", () => {
  const perms = AgentPerms.parse(SAMPLE_TOML);
  const claude = new ClaudeFormatter();
  const vibe = new VibeFormatter();

  assert.equal(claude.name, "claude");
  assert.equal(vibe.name, "vibe");

  assert.equal(claude.format(perms), claudeFragment(perms));
  assert.equal(claude.format(perms, { autonomous: true }), claudeFragment(perms));
  assert.equal(claude.readGrant("/opt/reference"), claudeReadGrant("/opt/reference"));

  assert.equal(vibe.format(perms), vibeBlock(perms, false));
  assert.equal(vibe.format(perms, { autonomous: false }), vibeBlock(perms, false));
  assert.equal(vibe.format(perms, { autonomous: true }), vibeBlock(perms, true));
  assert.deepEqual(vibe.effectiveDeny(perms), vibeDeny(perms, false));
  assert.deepEqual(vibe.effectiveDeny(perms, true), vibeDeny(perms, true));
  assert.equal(vibe.readGrant("/opt/reference"), vibeReadGrant("/opt/reference"));

  assert.equal(FORMATTERS.claude.format(perms), perms.format("claude"));
  assert.equal(FORMATTERS.vibe.format(perms), perms.format("vibe"));
  assert.equal(
    FORMATTERS.vibe.format(perms, { autonomous: true }),
    perms.format("vibe", { autonomous: true }),
  );
  assert.ok(Object.isFrozen(FORMATTERS));
});

test("VibeFormatter checkTarget and regenTarget manage individual target files", () => {
  const dir = makeTempDir();
  const targetFile = join(dir, ".vibe", "autonomous.toml");
  const perms = AgentPerms.parse(SAMPLE_TOML);
  const vibe = new VibeFormatter();

  assert.equal(vibe.checkTarget(targetFile, perms, { autonomous: true }), false);
  vibe.regenTarget(targetFile, perms, { autonomous: true });
  assert.equal(vibe.checkTarget(targetFile, perms, { autonomous: true }), true);
  assert.equal(vibe.checkTarget(targetFile, perms, { autonomous: false }), false);
});

test("AgentPerms.format supports custom TargetFormatter implementations", () => {
  const perms = AgentPerms.parse(SAMPLE_TOML);
  const customFormatter: TargetFormatter = {
    name: "custom",
    format(policy: PermissionsPolicy, options?: FormatOptions): string {
      const denied = options?.autonomous ? [...policy.deny, ...policy.autonomousDeny] : policy.deny;
      return `allow=${policy.allow.join(",")};deny=${denied.join(",")}`;
    },
  };

  assert.equal(perms.format(customFormatter), "allow=ls,git status,ls;deny=sudo,tmux");
  assert.equal(
    perms.format(customFormatter, { autonomous: true }),
    "allow=ls,git status,ls;deny=sudo,tmux,git push,sudo,git merge",
  );
  assert.throws(() => perms.format("nonexistent" as "claude"), /unknown formatter: nonexistent/);
});

test("AgentPerms.fromFile resolves targets from config dir or rootDir", () => {
  const configDir = makeTempDir("agent-perms-config-");
  const rootDir = makeTempDir("agent-perms-root-");
  const configPath = join(configDir, "permissions.toml");
  writeFileSync(configPath, SAMPLE_TOML);

  const defaultPerms = AgentPerms.fromFile(configPath);
  assert.equal(defaultPerms.baseDir, resolve(configDir));

  const rootedPerms = AgentPerms.fromFile(configPath, rootDir);
  assert.equal(rootedPerms.baseDir, resolve(rootDir));
  assert.deepEqual(rootedPerms.check().stale, [
    ".vibe/config.toml",
    ".vibe/agents/autonomous.toml",
  ]);

  const regenerated = rootedPerms.regen();
  assert.deepEqual(regenerated, [".vibe/config.toml", ".vibe/agents/autonomous.toml"]);
  assert.deepEqual(rootedPerms.check().stale, []);

  assert.ok(existsSync(join(rootDir, ".vibe/config.toml")));
  assert.ok(existsSync(join(rootDir, ".vibe/agents/autonomous.toml")));
  assert.equal(existsSync(join(configDir, ".vibe/config.toml")), false);
  assert.throws(() => AgentPerms.fromFile(join(configDir, "missing.toml")), ConfigError);
});

test("CLI --root resolves targets relative to --root", () => {
  const configDir = makeTempDir("agent-perms-cli-cfg-");
  const rootDir = makeTempDir("agent-perms-cli-root-");
  const configPath = join(configDir, "permissions.toml");
  writeFileSync(configPath, SAMPLE_TOML);

  assert.equal(main(["--root", rootDir, "--config", configPath, "check"]), 1);
  assert.equal(main(["--root", rootDir, "--config", configPath, "regen"]), 0);
  assert.equal(main(["--config", configPath, "--root", rootDir, "check"]), 0);
  assert.equal(main(["check", "--root", rootDir, "--config", configPath]), 0);

  const generated = readFileSync(join(rootDir, ".vibe/agents/autonomous.toml"), "utf8");
  assert.ok(generated.includes(`# ${MARK_BEGIN} vibe --autonomous`));
  assert.ok(generated.includes(`# ${MARK_END}`));
  assert.ok(generated.includes('"git push"'));
  assert.equal(existsSync(join(configDir, ".vibe/agents/autonomous.toml")), false);

  assert.equal(main(["--root"]), 2);
  assert.equal(main(["check", "--root"]), 2);
});

test("AgentPerms implements Config and legacy helpers keep working", () => {
  const configDir = makeTempDir("agent-perms-compat-cfg-");
  const rootDir = makeTempDir("agent-perms-compat-root-");
  const configPath = join(configDir, "permissions.toml");
  writeFileSync(configPath, SAMPLE_TOML);

  const loaded = loadConfig(configPath, rootDir);
  assert.equal(loaded.baseDir, resolve(rootDir));

  const perms = AgentPerms.fromFile(configPath, rootDir);
  assert.equal(claudeFragment(perms), perms.format("claude"));
  assert.equal(vibeBlock(perms, true), perms.format("vibe", { autonomous: true }));
  assert.deepEqual(checkTargets(perms).stale, [
    ".vibe/config.toml",
    ".vibe/agents/autonomous.toml",
  ]);
  assert.deepEqual(regenTargets(perms), [".vibe/config.toml", ".vibe/agents/autonomous.toml"]);
  assert.deepEqual(checkTargets(perms).stale, []);

  const updated = replaceBlock("header = true\n", vibeBlock(perms, false));
  assert.ok(updated.startsWith("header = true\n\n"));
  assert.ok(updated.includes(`# ${MARK_BEGIN}`));
});
