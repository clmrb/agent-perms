import assert from "node:assert/strict";
import { test } from "node:test";
import type { Config } from "./config.ts";
import { parseToml } from "./toml.ts";
import { MARK_BEGIN, MARK_END, vibeBlock, vibeDeny } from "./vibe.ts";

function makeConfig(overrides: Partial<Config> = {}): Config {
  return {
    path: "permissions.toml",
    baseDir: "/repo",
    allow: ["ls", "git status"],
    deny: ["tmux"],
    autonomousDeny: ["git push", "git merge"],
    readTools: ["read_file"],
    readPaths: ["/opt/reference"],
    targets: [],
    ...overrides,
  };
}

test("vibe block carries the markers and the allow/deny lists", () => {
  const block = vibeBlock(makeConfig(), false);
  assert.ok(block.startsWith(`# ${MARK_BEGIN} vibe —`));
  assert.ok(block.includes(`# ${MARK_END}\n`));
  assert.ok(block.includes(`allowlist = ["ls", "git status"]`));
  assert.ok(block.includes(`denylist = ["tmux"]`));
  assert.equal(block.includes("git push"), false);
});

test("autonomous variant appends the [autonomous] denies after the base denies", () => {
  assert.deepEqual(vibeDeny(makeConfig(), true), ["tmux", "git push", "git merge"]);
  const block = vibeBlock(makeConfig(), true);
  assert.ok(block.startsWith(`# ${MARK_BEGIN} vibe --autonomous —`));
  assert.ok(block.includes(`denylist = ["tmux", "git push", "git merge"]`));
});

test("a command denied in both lists appears once in the autonomous denylist", () => {
  const config = makeConfig({ deny: ["sudo", "tmux"], autonomousDeny: ["git push", "sudo"] });
  assert.deepEqual(vibeDeny(config, true), ["sudo", "tmux", "git push"]);
});

test("block is valid TOML for the generated tools tables", () => {
  const block = vibeBlock(makeConfig(), true);
  const data = parseToml(block);
  assert.deepEqual(data["tools"], {
    bash: {
      permission: "ask",
      allowlist: ["ls", "git status"],
      denylist: ["tmux", "git push", "git merge"],
    },
    read_file: {
      allowlist: ["vibe-path-read:directory_recursive:/opt/reference"],
    },
  });
});

test("no read-tool section when the config declares no read paths", () => {
  const block = vibeBlock(makeConfig({ readPaths: [] }), false);
  assert.equal(block.includes("[tools.read_file]"), false);
  assert.equal(block.includes("vibe-path-read"), false);
});
