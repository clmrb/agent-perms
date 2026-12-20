import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { ConfigError, loadConfig, parseConfig } from "./config.ts";

const here = dirname(fileURLToPath(import.meta.url));

test("loads and validates the canonical config", () => {
  const config = loadConfig(join(here, "fixtures", "permissions.toml"));
  assert.deepEqual(config.allow, ["ls", "git status"]);
  assert.deepEqual(config.deny, ["sudo"]);
  assert.deepEqual(config.autonomousDeny, ["git push"]);
  assert.deepEqual(config.readTools, ["read_file"]);
  assert.deepEqual(config.readPaths, ["/opt/reference"]);
  assert.deepEqual(config.targets, [
    { path: ".vibe/config.toml", autonomous: false, harness: "vibe" },
    { path: ".vibe/agents/autonomous.toml", autonomous: true, harness: "vibe" },
  ]);
});

test("read section is optional and read tools default to read_file", () => {
  const config = loadConfig(join(here, "fixtures", "minimal.toml"));
  assert.deepEqual(config.readTools, ["read_file"]);
  assert.deepEqual(config.readPaths, []);
  assert.deepEqual(config.targets, []);
});

test("rejects a config without [bash] or with malformed values", () => {
  assert.throws(() => loadConfig(join(here, "missing-file.toml")), ConfigError);
  const missingBash = join(here, "fixtures", "no-bash.toml");
  assert.throws(() => loadConfig(missingBash), /missing \[bash\] table/);
  const badTarget = join(here, "fixtures", "bad-target.toml");
  assert.throws(() => loadConfig(badTarget), /non-empty "path" string/);
  const badList = join(here, "fixtures", "bad-list.toml");
  assert.throws(() => loadConfig(badList), /"allow" must be an array of strings/);
});

test("the shipped example config loads and validates", () => {
  const config = loadConfig(join(here, "..", "permissions.example.toml"));
  assert.ok(config.allow.length > 0);
  for (const command of [...config.allow, ...config.deny, ...config.autonomousDeny]) {
    assert.equal(typeof command, "string");
  }
});

test("a target defaults to the vibe harness and accepts agy", () => {
  const config = parseConfig(
    `
[bash]
allow = ["ls"]

[[target]]
path = "a.toml"

[[target]]
path = ".agy/settings.json"
harness = "agy"
autonomous = true
`,
    { path: "permissions.toml" },
  );
  assert.deepEqual(config.targets, [
    { path: "a.toml", autonomous: false, harness: "vibe" },
    { path: ".agy/settings.json", autonomous: true, harness: "agy" },
  ]);
});

test("rejects an unknown target harness", () => {
  const source = `
[bash]
allow = ["ls"]

[[target]]
path = "x.json"
harness = "codex"
`;
  assert.throws(
    () => parseConfig(source, { path: "permissions.toml" }),
    /"harness" must be "vibe" or "agy"/,
  );
});
