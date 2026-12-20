import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  agyFragment,
  agyPermissions,
  agySettings,
  mergeAgySettings,
  sameAgyPermissions,
} from "./agy.ts";
import type { Config } from "./config.ts";
import { ConfigError } from "./config.ts";
import { FORMATTERS } from "./formatters.ts";
import { main } from "./main.ts";
import { checkAgyTarget, regenAgyTarget } from "./targets.ts";

function makeConfig(overrides: Partial<Config> = {}): Config {
  return {
    path: "permissions.toml",
    baseDir: "/repo",
    allow: ["ls", "git status"],
    deny: ["sudo"],
    autonomousDeny: ["git push", "git merge"],
    readTools: ["read_file"],
    readPaths: ["/opt/reference"],
    targets: [],
    ...overrides,
  };
}

function tempDir(): string {
  return mkdtempSync(join(tmpdir(), "agent-perms-agy-"));
}

// --- Rendering -------------------------------------------------------------

test("allowed prefixes become command(prefix), read paths become read_file(dir)", () => {
  assert.deepEqual(agyPermissions(makeConfig(), false), {
    allow: ["command(ls)", "command(git status)", "read_file(/opt/reference)"],
    deny: ["command(sudo)"],
  });
});

test("the settings text is a JSON object with a permissions key and a trailing newline", () => {
  const text = agySettings(makeConfig(), false);
  assert.ok(text.endsWith("\n"));
  const parsed = JSON.parse(text);
  assert.deepEqual(Object.keys(parsed), ["permissions"]);
  assert.deepEqual(parsed.permissions, agyPermissions(makeConfig(), false));
});

test("the global fragment is the same permissions object as the interactive settings file", () => {
  assert.equal(agyFragment(makeConfig()), agySettings(makeConfig(), false));
});

test("duplicate prefixes and read paths are listed once", () => {
  const perms = agyPermissions(
    makeConfig({
      allow: ["ls", "ls"],
      deny: ["sudo", "sudo"],
      readPaths: ["/opt/reference", "/opt/reference/"],
    }),
    false,
  );
  assert.deepEqual(perms.allow, ["command(ls)", "read_file(/opt/reference)"]);
  assert.deepEqual(perms.deny, ["command(sudo)"]);
});

test("interactive settings never carry the autonomous denies", () => {
  const perms = agyPermissions(makeConfig(), false);
  assert.equal(perms.deny.includes("command(git push)"), false);
  assert.equal(perms.deny.includes("command(git merge)"), false);
});

test("autonomous settings append the autonomous denies after the base denies", () => {
  const perms = agyPermissions(makeConfig(), true);
  assert.deepEqual(perms.deny, ["command(sudo)", "command(git push)", "command(git merge)"]);
  assert.deepEqual(perms.allow, agyPermissions(makeConfig(), false).allow);
});

test("read paths are normalized: trailing slashes removed", () => {
  const perms = agyPermissions(makeConfig({ readPaths: ["/var/log/app///"] }), false);
  assert.deepEqual(perms.allow.slice(-1), ["read_file(/var/log/app)"]);
});

// --- Non-expressible rules are refused, never widened silently ------------

test("a regex prefix is refused (agy would read it as a regular expression)", () => {
  assert.throws(() => agyPermissions(makeConfig({ allow: ["regex:git (status|log)"] }), false), {
    name: "ConfigError",
    message: /regex/,
  });
  assert.throws(() => agyPermissions(makeConfig({ deny: ["regex:rm .*"] }), false), ConfigError);
});

test("a bare wildcard or an empty prefix is refused (command(*) would allow everything)", () => {
  assert.throws(() => agyPermissions(makeConfig({ allow: ["*"] }), false), ConfigError);
  assert.throws(() => agyPermissions(makeConfig({ allow: ["git *"] }), false), ConfigError);
  assert.throws(() => agyPermissions(makeConfig({ deny: [""] }), false), ConfigError);
  assert.throws(() => agyPermissions(makeConfig({ deny: ["  "] }), false), ConfigError);
});

test("a prefix with parentheses, or surrounding blanks, is refused", () => {
  assert.throws(() => agyPermissions(makeConfig({ allow: ["git (status)"] }), false), ConfigError);
  assert.throws(() => agyPermissions(makeConfig({ allow: [" ls"] }), false), ConfigError);
});

test("a relative read path is refused (its base directory is not documented)", () => {
  assert.throws(() => agyPermissions(makeConfig({ readPaths: ["docs"] }), false), /absolute/);
  assert.throws(() => agyPermissions(makeConfig({ readPaths: ["~/notes"] }), false), ConfigError);
});

test("read paths with a wildcard are refused", () => {
  assert.throws(() => agyPermissions(makeConfig({ readPaths: ["/opt/*"] }), false), ConfigError);
});

test("read paths need read_file as their only read tool, else they would be dropped", () => {
  assert.throws(() => agyPermissions(makeConfig({ readTools: ["grep"] }), false), /read_file/);
  assert.throws(() => agyPermissions(makeConfig({ readTools: [] }), false), /read_file/);
  // No read path: the read tool list is irrelevant and accepted.
  assert.doesNotThrow(() => agyPermissions(makeConfig({ readTools: [], readPaths: [] }), false));
});

// --- Semantic comparison ---------------------------------------------------

test("sameAgyPermissions ignores order, rejects drift and extra keys", () => {
  const expected = agyPermissions(makeConfig(), false);
  const reordered = {
    deny: [...expected.deny],
    allow: [...expected.allow].reverse(),
  };
  assert.equal(sameAgyPermissions(reordered, expected), true);
  assert.equal(
    sameAgyPermissions({ ...expected, allow: expected.allow.slice(1) }, expected),
    false,
  );
  assert.equal(sameAgyPermissions({ ...expected, ask: ["command(*)"] }, expected), false);
  assert.equal(sameAgyPermissions("not an object", expected), false);
  assert.equal(sameAgyPermissions({ allow: "command(ls)", deny: [] }, expected), false);
});

// --- Targets on disk: check and regen --------------------------------------

test("check: missing or unparsable target is stale", () => {
  const dir = tempDir();
  const config = makeConfig();
  assert.equal(checkAgyTarget(join(dir, "absent.json"), config, false), false);
  const broken = join(dir, "broken.json");
  writeFileSync(broken, "{ not json");
  assert.equal(checkAgyTarget(broken, config, false), false);
  const array = join(dir, "array.json");
  writeFileSync(array, "[]");
  assert.equal(checkAgyTarget(array, config, false), false);
});

test("check: a target generated from the config is in sync, whatever its other keys", () => {
  const dir = tempDir();
  const config = makeConfig();
  const file = join(dir, "settings.json");
  writeFileSync(file, JSON.stringify({ trustedWorkspaces: ["/x"], permissions: {} }));
  regenAgyTarget(file, config, false);
  assert.equal(checkAgyTarget(file, config, false), true);
});

test("check: an interactive target fails the autonomous check and the reverse", () => {
  const dir = tempDir();
  const config = makeConfig();
  const interactive = join(dir, "settings.json");
  regenAgyTarget(interactive, config, false);
  assert.equal(checkAgyTarget(interactive, config, true), false);
  const autonomous = join(dir, "settings.autonomous.json");
  regenAgyTarget(autonomous, config, true);
  assert.equal(checkAgyTarget(autonomous, config, false), false);
  assert.equal(checkAgyTarget(autonomous, config, true), true);
});

test("regen keeps the other top-level keys and replaces only permissions", () => {
  const dir = tempDir();
  const file = join(dir, "settings.json");
  writeFileSync(
    file,
    JSON.stringify({ trustedWorkspaces: ["/home/me"], permissions: { allow: ["command(old)"] } }),
  );
  regenAgyTarget(file, makeConfig(), false);
  const written = JSON.parse(readFileSync(file, "utf8"));
  assert.deepEqual(Object.keys(written), ["trustedWorkspaces", "permissions"]);
  assert.deepEqual(written.trustedWorkspaces, ["/home/me"]);
  assert.deepEqual(written.permissions, agyPermissions(makeConfig(), false));
});

test("regen refuses to overwrite a target that is not a JSON object", () => {
  const dir = tempDir();
  const file = join(dir, "settings.json");
  writeFileSync(file, "[1, 2]");
  assert.throws(() => regenAgyTarget(file, makeConfig(), false), ConfigError);
  assert.equal(readFileSync(file, "utf8"), "[1, 2]");
});

test("mergeAgySettings is idempotent", () => {
  const once = mergeAgySettings({ theme: "dark" }, makeConfig(), false);
  const twice = mergeAgySettings(JSON.parse(once), makeConfig(), false);
  assert.equal(twice, once);
});

// --- Formatter and CLI -----------------------------------------------------

test("the agy formatter renders the settings object and checks and regenerates targets", () => {
  const formatter = FORMATTERS.agy;
  assert.equal(formatter.name, "agy");
  assert.equal(
    formatter.format(makeConfig(), { autonomous: true }),
    agySettings(makeConfig(), true),
  );
  const dir = tempDir();
  const file = join(dir, "settings.json");
  formatter.regenTarget?.(file, makeConfig(), { autonomous: false });
  assert.equal(formatter.checkTarget?.(file, makeConfig(), { autonomous: false }), true);
});

test("the agy CLI prints the interactive settings, or the autonomous ones with --autonomous", () => {
  const dir = tempDir();
  writeFileSync(
    join(dir, "permissions.toml"),
    `
[bash]
allow = ["ls"]
deny = ["sudo"]

[autonomous]
deny = ["git push"]
`,
  );
  const written: string[] = [];
  const original = process.stdout.write.bind(process.stdout);
  process.stdout.write = ((chunk: string | Uint8Array) => {
    written.push(String(chunk));
    return true;
  }) as typeof process.stdout.write;
  try {
    assert.equal(main(["--config", join(dir, "permissions.toml"), "agy"]), 0);
    assert.equal(main(["--config", join(dir, "permissions.toml"), "agy", "--autonomous"]), 0);
  } finally {
    process.stdout.write = original;
  }
  const [interactive, autonomous] = written.map((text) => JSON.parse(text).permissions.deny);
  assert.deepEqual(interactive, ["command(sudo)"]);
  assert.deepEqual(autonomous, ["command(sudo)", "command(git push)"]);
});

test("a rule agy cannot express fails check with exit 2, not a widened file", () => {
  const dir = tempDir();
  writeFileSync(
    join(dir, "permissions.toml"),
    `
[bash]
allow = ["*"]
deny = []

[[target]]
path = "settings.json"
harness = "agy"
`,
  );
  assert.equal(main(["--config", join(dir, "permissions.toml"), "regen"]), 2);
  assert.equal(existsSync(join(dir, "settings.json")), false);
});
