import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig } from "./config.ts";
import { checkTargets, regenTargets, replaceBlock } from "./targets.ts";
import { MARK_BEGIN, MARK_END, vibeBlock } from "./vibe.ts";

const CONFIG = `
[bash]
allow = ["ls", "git status"]
deny = ["tmux"]

[autonomous]
deny = ["git push"]

[[target]]
path = ".vibe/config.toml"
autonomous = false

[[target]]
path = "agents/autonomous.toml"
autonomous = true
`;

function setup(): string {
  const dir = mkdtempSync(join(tmpdir(), "agent-perms-"));
  writeFileSync(join(dir, "permissions.toml"), CONFIG);
  return dir;
}

test("regen creates a missing target with the block appended", () => {
  const dir = setup();
  const config = loadConfig(join(dir, "permissions.toml"));
  const regenerated = regenTargets(config);
  assert.deepEqual(regenerated, [".vibe/config.toml", "agents/autonomous.toml"]);
  const interactive = readFileSync(join(dir, ".vibe/config.toml"), "utf8");
  assert.equal(interactive, vibeBlock(config, false));
  const autonomous = readFileSync(join(dir, "agents/autonomous.toml"), "utf8");
  assert.ok(autonomous.includes('"git push"'));
});

test("regen preserves the surrounding file, including an applied_migrations stamp", () => {
  const dir = setup();
  mkdirSync(join(dir, ".vibe"), { recursive: true });
  const target = join(dir, ".vibe/config.toml");
  writeFileSync(
    target,
    'applied_migrations = ["some_migration_v1"]\n\n[theme]\ndark = true\n',
  );
  const config = loadConfig(join(dir, "permissions.toml"));
  regenTargets(config);
  const text = readFileSync(target, "utf8");
  assert.ok(text.includes('applied_migrations = ["some_migration_v1"]'));
  assert.ok(text.includes("[theme]"));
  assert.ok(text.includes(`# ${MARK_BEGIN}`));
});

test("regen is idempotent (second run leaves the file byte-identical)", () => {
  const dir = setup();
  const config = loadConfig(join(dir, "permissions.toml"));
  regenTargets(config);
  const before = readFileSync(join(dir, ".vibe/config.toml"), "utf8");
  regenTargets(config);
  const after = readFileSync(join(dir, ".vibe/config.toml"), "utf8");
  assert.equal(after, before);
});

test("check passes after regen, fails on a stale, missing or unparsable target", () => {
  const dir = setup();
  const config = loadConfig(join(dir, "permissions.toml"));
  assert.deepEqual(checkTargets(config).stale, [
    ".vibe/config.toml",
    "agents/autonomous.toml",
  ]);
  regenTargets(config);
  assert.deepEqual(checkTargets(config).stale, []);

  // Stale: an extra command in the target allowlist.
  const target = join(dir, ".vibe/config.toml");
  const text = readFileSync(target, "utf8").replace('"ls",', '"ls", "curl",');
  writeFileSync(target, text);
  assert.deepEqual(checkTargets(config).stale, [".vibe/config.toml"]);

  // Unparsable target counts as stale, not as a crash.
  writeFileSync(join(dir, "agents/autonomous.toml"), "not = = toml");
  assert.deepEqual(checkTargets(config).stale, [".vibe/config.toml", "agents/autonomous.toml"]);
});

test("replaceBlock replaces only the marked block and appends when absent", () => {
  const config = { block: `# ${MARK_BEGIN} vibe\n[tools.bash]\n# ${MARK_END}\n` };
  const fresh = vibeBlock({ ...loadConfigFixture(), allow: ["new"], targets: [] }, false);
  const replaced = replaceBlock(`before\n\n${config.block}\nafter\n`, fresh);
  assert.ok(replaced.startsWith("before\n\n"));
  assert.ok(replaced.endsWith("after\n"));
  assert.ok(replaced.includes('allowlist = ["new"]'));
  const appended = replaceBlock("existing\n", fresh);
  assert.ok(appended.startsWith("existing\n\n"));
  assert.equal(replaceBlock("", fresh), fresh);
});

function loadConfigFixture() {
  const dir = mkdtempSync(join(tmpdir(), "agent-perms-"));
  writeFileSync(join(dir, "permissions.toml"), CONFIG);
  return loadConfig(join(dir, "permissions.toml"));
}
