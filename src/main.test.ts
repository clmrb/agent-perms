import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { main } from "./main.ts";

const CONFIG = `
[bash]
allow = ["ls"]
deny = ["tmux"]

[[target]]
path = "vibe.toml"
autonomous = false
`;

function setup(): string {
  const dir = mkdtempSync(join(tmpdir(), "agent-perms-"));
  writeFileSync(join(dir, "permissions.toml"), CONFIG);
  return dir;
}

test("no command or unknown command/flag prints usage and exits 2", () => {
  assert.equal(main([]), 2);
  assert.equal(main(["--config", "permissions.toml"]), 2);
  assert.equal(main(["deploy"]), 2);
  assert.equal(main(["vibe", "--nonsense"]), 2);
  assert.equal(main(["--config"]), 2);
});

test("--help and -h print usage and exit 0, even without a config", () => {
  assert.equal(main(["--help"]), 0);
  assert.equal(main(["-h"]), 0);
  assert.equal(main(["--config", "/nonexistent/permissions.toml", "check", "--help"]), 0);
});

test("missing config file exits 2 with a clear message", () => {
  assert.equal(main(["--config", "/nonexistent/permissions.toml", "check"]), 2);
});

test("regen exits 0 and check exits 1 before, 0 after", () => {
  const dir = setup();
  const config = join(dir, "permissions.toml");
  assert.equal(main(["--config", config, "check"]), 1);
  assert.equal(main(["--config", config, "regen"]), 0);
  assert.equal(main(["--config", config, "check"]), 0);
  const target = readFileSync(join(dir, "vibe.toml"), "utf8");
  assert.ok(target.includes("[tools.bash]"));
});

test("claude and vibe exit 0", () => {
  const dir = setup();
  const config = join(dir, "permissions.toml");
  assert.equal(main(["--config", config, "claude"]), 0);
  assert.equal(main(["--config", config, "vibe"]), 0);
  assert.equal(main(["--config", config, "vibe", "--autonomous"]), 0);
});
