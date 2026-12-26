import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { sign } from "./sign.ts";

const before = process.env.NO_COLOR;
beforeEach(() => {
  delete process.env.NO_COLOR;
});
afterEach(() => {
  if (before === undefined) delete process.env.NO_COLOR;
  else process.env.NO_COLOR = before;
});

test("the sign is green or red in a terminal", () => {
  assert.equal(sign(true, { isTTY: true }), "\u001b[32m⢎⣉⠶⣉⡱\u001b[0m ");
  assert.equal(sign(false, { isTTY: true }), "\u001b[31m⢎⣉⠶⣉⡱\u001b[0m ");
});

test("nothing is added outside a terminal or with NO_COLOR", () => {
  assert.equal(sign(true, {}), "");
  process.env.NO_COLOR = "1";
  assert.equal(sign(true, { isTTY: true }), "");
});
