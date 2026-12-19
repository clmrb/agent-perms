# Install

Every channel ships the same zero-dependency CLI (Node 22+; Deno and Bun work too).

## Try it now, nothing installed

```sh
npx @clmrb/agent-perms check
```

`pnpm dlx @clmrb/agent-perms check` and `bunx @clmrb/agent-perms check` work too.

## In a project

Pinned, so CI and teammates run the same version:

```sh
pnpm add -D --save-exact @clmrb/agent-perms   # or npm install -D / bun add -d
pnpm exec agent-perms check
```

## On your machine

A global `agent-perms` command (one ~17 KB file, checksum-verified, installed
to `~/.local/bin`):

```sh
curl -fsSL https://raw.githubusercontent.com/clmrb/agent-perms/main/install.sh | sh
```

- `AGENT_PERMS_INSTALL_DIR` changes the destination.
- `AGENT_PERMS_VERSION=<tag>` pins a [release](https://github.com/clmrb/agent-perms/releases).
- The script refuses a file that does not match the release `SHA256SUMS`.

## Manual download

Take `agent-perms.mjs` from a [release](https://github.com/clmrb/agent-perms/releases)
and run `node agent-perms.mjs check`. To verify it was built by this repository's
`Release` workflow:

```sh
gh attestation verify agent-perms.mjs --repo clmrb/agent-perms
```

## Deno, from JSR

```sh
deno run --allow-read --allow-write jsr:@clmrb/agent-perms/cli check
```

JSR from Node: `pnpm add -D jsr:@clmrb/agent-perms` (pnpm 10.9+) gives the
TypeScript API; the npm package is the one that provides the `agent-perms`
command. Deno skips versions published less than 24 hours ago by default
(`minimumDependencyAge`).

## Provenance

Every release is published to npm, JSR and GitHub releases by this repository's
`Release` workflow, without any stored token (OIDC trusted publishing), with a
provenance attestation: `npm audit signatures` checks the npm one; JSR shows it
on the package page.

## Without a registry

Vendor the `src/` directory into your repository, or clone this repository and
call `node /path/to/agent-perms/src/cli.ts` (Node 23.6+ runs the TypeScript as
is; Node 22 needs `NODE_OPTIONS=--experimental-strip-types`). Node does not
strip types under `node_modules`, which is why the npm package ships compiled
JavaScript.
