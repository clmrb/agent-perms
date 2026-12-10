import { test } from "node:test";
import assert from "node:assert/strict";
import { parseToml, TomlError } from "./toml.ts";

test("parses tables, dotted keys, comments and multi-line arrays", () => {
  const data = parseToml(`
# canonical permissions
[bash]
allow = [
  "ls", # inline comment
  "git status",
]
deny = ["tmux"]

[tools.bash]
permission = "ask"

[[target]]
path = "a.toml"
autonomous = true

[[target]]
path = "b.toml"
autonomous = false
`);
  assert.deepEqual(data["bash"], { allow: ["ls", "git status"], deny: ["tmux"] });
  assert.deepEqual(data["tools"], { bash: { permission: "ask" } });
  assert.deepEqual(data["target"], [
    { path: "a.toml", autonomous: true },
    { path: "b.toml", autonomous: false },
  ]);
});

test("parses string escapes, quoted keys, booleans and numbers", () => {
  const data = parseToml(`
escaped = "a\\"b\\\\c\\nd\\te"
literal = 'no \\n escape'
"quoted key" = 1
hex = 0xff
octal = 0o17
binary = 0b1011
float = -1.5e3
yes = true
no = false
empty = []
nested = [[1, 2], [3]]
`);
  assert.equal(data["escaped"], 'a"b\\c\nd\te');
  assert.equal(data["literal"], "no \\n escape");
  assert.equal(data["quoted key"], 1);
  assert.equal(data["hex"], 255);
  assert.equal(data["octal"], 15);
  assert.equal(data["binary"], 11);
  assert.equal(data["float"], -1500);
  assert.equal(data["yes"], true);
  assert.equal(data["no"], false);
  assert.deepEqual(data["empty"], []);
  assert.deepEqual(data["nested"], [[1, 2], [3]]);
});

test("rejects invalid TOML with a line number", () => {
  assert.throws(() => parseToml('key = "unterminated'), TomlError);
  assert.throws(() => parseToml("key = 1 extra"), TomlError);
  assert.throws(() => parseToml("key = 2026-12-10"), TomlError);
  assert.throws(() => parseToml('key = """multi\nline"""'), TomlError);
  // A plain array is not a table: neither a header nor `[[...]]` may descend into it.
  assert.throws(() => parseToml("a = [[1]]\n[a.b]"), TomlError);
  assert.throws(() => parseToml("a = [1]\n[[a]]"), TomlError);
  assert.throws(
    () => parseToml("a = 1\nbad = = 2"),
    (error: unknown) => {
      assert.ok(error instanceof TomlError);
      assert.match(error.message, /line 2/);
      return true;
    },
  );
});
