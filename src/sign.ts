/** The e8g sign, a lying 8 drawn in five braille characters. */
const SIGN = "⢎⣉⠶⣉⡱";

/**
 * Sign to print before a result: green when it is good, red when it is not.
 * Empty outside a terminal (pipes, files, CI) and when `NO_COLOR` is set, so
 * that scripts keep reading the same text.
 *
 * @param ok Whether the result is good.
 * @param stream Where the result is printed.
 * @returns The coloured sign and a space, or an empty string.
 */
export function sign(ok: boolean, stream: { isTTY?: boolean } = process.stdout): string {
  if (stream.isTTY !== true || noColor()) return "";
  return `\u001b[${ok ? 32 : 31}m${SIGN}\u001b[0m `;
}

function noColor(): boolean {
  // Deno asks for a permission when process.env is read, but not for this flag.
  const deno = (globalThis as { Deno?: { noColor: boolean } }).Deno;
  return deno !== undefined ? deno.noColor : Boolean(process.env.NO_COLOR);
}
