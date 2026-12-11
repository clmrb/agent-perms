import assert from "node:assert/strict";
import { test } from "node:test";
import { claudeFragment, claudeReadGrant } from "./claude.ts";
import type { Config } from "./config.ts";

function makeConfig(overrides: Partial<Config> = {}): Config {
  return {
    path: "permissions.toml",
    baseDir: "/repo",
    allow: ["ls", "git status"],
    deny: ["tmux"],
    autonomousDeny: ["git push"],
    readTools: ["read_file"],
    readPaths: ["/opt/reference"],
    targets: [],
    ...overrides,
  };
}

test("lists both Bash forms per allowed command, denies with Bash(cmd:*)", () => {
  const fragment = JSON.parse(claudeFragment(makeConfig()));
  assert.deepEqual(fragment.permissions.allow, [
    "Bash(ls)",
    "Bash(ls:*)",
    "Bash(git status)",
    "Bash(git status:*)",
    "Read(//opt/reference/**)",
  ]);
  assert.deepEqual(fragment.permissions.deny, ["Bash(tmux:*)"]);
});

test("read grants follow Claude Code path rules", () => {
  // "//" marks an absolute path; a single "/" would be relative to the settings file.
  assert.equal(claudeReadGrant("/opt/reference"), "Read(//opt/reference/**)");
  assert.equal(claudeReadGrant("/opt/reference/"), "Read(//opt/reference/**)");
  assert.equal(claudeReadGrant("~/notes"), "Read(~/notes/**)");
  assert.equal(claudeReadGrant("./docs"), "Read(./docs/**)");
  assert.equal(claudeReadGrant("docs"), "Read(./docs/**)");
});

test("duplicate commands are listed once", () => {
  const fragment = JSON.parse(
    claudeFragment(makeConfig({ allow: ["ls", "ls"], deny: ["tmux", "tmux"] })),
  );
  assert.deepEqual(
    fragment.permissions.allow.filter((r: string) => r === "Bash(ls)"),
    ["Bash(ls)"],
  );
  assert.deepEqual(fragment.permissions.deny, ["Bash(tmux:*)"]);
});

test("deny only lists [bash] deny, never the autonomous denies", () => {
  const fragment = JSON.parse(claudeFragment(makeConfig()));
  assert.equal(fragment.permissions.deny.includes("Bash(git push:*)"), false);
});

test("fragment is valid JSON with a trailing newline", () => {
  const text = claudeFragment(makeConfig());
  assert.ok(text.endsWith("\n"));
  assert.doesNotThrow(() => JSON.parse(text));
});
