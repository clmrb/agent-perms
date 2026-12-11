#!/usr/bin/env node
/**
 * The `agent-perms` command line: runs `main` (from the package root) on the process arguments
 * and sets the exit code. Works on Node 22+, Deno and Bun.
 *
 * @example Run it from JSR with Deno
 * ```sh
 * deno run --allow-read --allow-write jsr:@clmrb/agent-perms/cli check
 * ```
 *
 * @module
 */
import { main } from "./main.ts";

process.exitCode = main(process.argv.slice(2));
