# Changelog

- 0.1.7: same code as 0.1.6; banner, demo and mark follow the light/dark theme
  on npm and JSR.
- 0.1.6: same code as 0.1.5; shorter README with the detail moved to `docs/`,
  regenerated banner, demo and mark.
- 0.1.5: same code as 0.1.4, republished because the JSR 0.1.4 lost its
  provenance to a transparency log error; the JSR release step now detects that
  case and retries before the upload.
- 0.1.4: README with install methods up front and badges on npm and JSR; code
  linted and formatted with Biome; the release retries npm publishing on a
  transparency log error.
- 0.1.3: API documentation for JSR (module docs, `main`); tested on Node, Deno
  and Bun.
- 0.1.2: `install.sh` and a single-file `agent-perms.mjs` attached to each
  GitHub release (checksums, build provenance attestation); `npx` / `pnpm dlx`
  documented.
- 0.1.1: npm package `@clmrb/agent-perms` (compiled to `dist/`) and JSR package
  of the same name; Claude read grants use `//` for absolute paths (a single
  `/` is relative to the settings file in Claude Code); `--help` exits 0;
  duplicate commands are listed once.
- 0.1.0: first public version.
