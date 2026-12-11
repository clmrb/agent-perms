/**
 * Minimal TOML subset parser — zero dependency.
 *
 * Supports: comments, bare and quoted keys, dotted keys, table and array-of-table
 * headers, basic and literal strings, arrays (possibly spanning lines, with
 * comments inside), booleans and numbers (decimal, hex, octal, binary, floats).
 * Enough for agent-perms config files and generated harness targets; exotic
 * TOML (multi-line strings, dates, inline tables) is rejected with a clear error.
 */
export type TomlValue = string | number | boolean | TomlValue[];
export type TomlTable = { [key: string]: TomlValue | TomlTable | TomlTable[] };

export class TomlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TomlError";
  }
}

const BARE_KEY = /[A-Za-z0-9_-]/;
const NUMBER =
  /^[+-]?(0x[0-9a-fA-F_]+|0o[0-7_]+|0b[01_]+|\d[\d_]*(\.\d[\d_]*)?([eE][+-]?\d[\d_]*)?)/;

function isTable(value: unknown): value is TomlTable {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseToml(text: string): TomlTable {
  const root: TomlTable = {};
  let current: TomlTable = root;
  let pos = 0;

  // A function declaration (not an arrow) so TypeScript narrows on `never`.
  function fail(message: string): never {
    const line = text.slice(0, pos).split("\n").length;
    throw new TomlError(`line ${line}: ${message}`);
  }

  const skipSpaces = () => {
    while (text[pos] === " " || text[pos] === "\t") pos++;
  };

  const skipTrivia = () => {
    while (pos < text.length) {
      const c = text[pos];
      if (c === " " || c === "\t" || c === "\n" || c === "\r") {
        pos++;
      } else if (c === "#") {
        while (pos < text.length && text[pos] !== "\n") pos++;
      } else {
        break;
      }
    }
  };

  function parseString(): string {
    const quote = text[pos];
    if (text.startsWith('"""', pos) || text.startsWith("'''", pos)) {
      fail("multi-line strings are not supported");
    }
    pos++;
    let out = "";
    while (pos < text.length) {
      const c = text[pos];
      if (c === quote) {
        pos++;
        return out;
      }
      if (c === "\n") fail("newline inside a single-line string");
      if (quote === '"' && c === "\\") {
        pos++;
        const escaped = text[pos];
        const simple: Record<string, string> = {
          '"': '"',
          "\\": "\\",
          b: "\b",
          t: "\t",
          n: "\n",
          f: "\f",
          r: "\r",
        };
        if (escaped !== undefined && escaped in simple) {
          out += simple[escaped];
          pos++;
          continue;
        }
        if (escaped === "u" || escaped === "U") {
          const width = escaped === "u" ? 4 : 8;
          const hex = text.slice(pos + 1, pos + 1 + width);
          if (hex.length < width || !/^[0-9a-fA-F]+$/.test(hex)) {
            fail("invalid unicode escape");
          }
          out += String.fromCodePoint(parseInt(hex, 16));
          pos += 1 + width;
          continue;
        }
        fail("invalid escape sequence");
      }
      out += c;
      pos++;
    }
    return fail("unterminated string");
  }

  function parseValue(): TomlValue {
    skipTrivia();
    const c = text[pos];
    if (c === '"' || c === "'") return parseString();
    if (c === "[") return parseArray();
    if (text.startsWith("true", pos)) {
      pos += 4;
      return true;
    }
    if (text.startsWith("false", pos)) {
      pos += 5;
      return false;
    }
    const match = NUMBER.exec(text.slice(pos));
    if (match) {
      pos += match[0].length;
      const raw = match[0].replace(/_/g, "").toLowerCase();
      if (raw.startsWith("0x")) return parseInt(raw.slice(2), 16);
      if (raw.startsWith("0o")) return parseInt(raw.slice(2), 8);
      if (raw.startsWith("0b")) return parseInt(raw.slice(2), 2);
      if (/[.e]/.test(raw.slice(1))) return parseFloat(raw);
      return parseInt(raw, 10);
    }
    return fail(
      "unsupported value (multi-line strings, dates and inline tables are not supported)",
    );
  }

  function parseArray(): TomlValue[] {
    pos++; // consume '['
    const items: TomlValue[] = [];
    for (;;) {
      skipTrivia();
      if (pos >= text.length) fail("unterminated array");
      if (text[pos] === "]") {
        pos++;
        return items;
      }
      items.push(parseValue());
      skipTrivia();
      if (text[pos] === ",") {
        pos++;
        continue;
      }
      if (text[pos] === "]") {
        pos++;
        return items;
      }
      fail("expected ',' or ']' in array");
    }
  }

  function parseKeyParts(): string[] {
    const parts: string[] = [];
    for (;;) {
      skipSpaces();
      if (text[pos] === '"' || text[pos] === "'") {
        parts.push(parseString());
      } else {
        const start = pos;
        while (pos < text.length && BARE_KEY.test(text[pos])) pos++;
        if (pos === start) fail("expected a key");
        parts.push(text.slice(start, pos));
      }
      skipSpaces();
      if (text[pos] === ".") {
        pos++;
        continue;
      }
      return parts;
    }
  }

  // Descend into `key` of `table`, creating an empty table when missing. Existing
  // arrays of tables descend into their last element (the one being defined).
  function descend(table: TomlTable, key: string): TomlTable {
    const existing = table[key];
    if (existing === undefined) {
      const next: TomlTable = {};
      table[key] = next;
      return next;
    }
    if (Array.isArray(existing)) {
      const last = existing[existing.length - 1];
      if (isTable(last)) return last;
      fail(`key "${key}" already holds a non-table value`);
    }
    if (isTable(existing)) return existing;
    return fail(`key "${key}" already holds a non-table value`);
  }

  function parseHeader() {
    const isArrayOfTables = text.startsWith("[[", pos);
    pos += isArrayOfTables ? 2 : 1;
    const parts = parseKeyParts();
    skipSpaces();
    const close = isArrayOfTables ? "]]" : "]";
    if (!text.startsWith(close, pos)) fail("unterminated table header");
    pos += close.length;
    let table = root;
    for (let k = 0; k < parts.length - 1; k++) {
      table = descend(table, parts[k]);
    }
    const key = parts[parts.length - 1];
    if (isArrayOfTables) {
      const existing = table[key];
      let rows: TomlTable[];
      if (existing === undefined) rows = [];
      else if (Array.isArray(existing) && existing.every(isTable)) rows = existing as TomlTable[];
      else return fail(`key "${key}" already holds a non-table value`);
      const row: TomlTable = {};
      rows.push(row);
      table[key] = rows;
      current = row;
    } else {
      current = descend(table, key);
    }
  }

  for (;;) {
    skipTrivia();
    if (pos >= text.length) break;
    if (text[pos] === "[") {
      parseHeader();
      continue;
    }
    const parts = parseKeyParts();
    skipSpaces();
    if (text[pos] !== "=") fail("expected '=' after key");
    pos++;
    const value = parseValue();
    skipSpaces();
    if (pos < text.length && text[pos] !== "\n" && text[pos] !== "\r" && text[pos] !== "#") {
      fail("unexpected content after value");
    }
    let table = current;
    for (let k = 0; k < parts.length - 1; k++) {
      table = descend(table, parts[k]);
    }
    table[parts[parts.length - 1]] = value;
  }
  return root;
}
