# CI

Run the semantic check and the tests on every push and pull request — a stale
generated config then fails the build instead of surprising an agent session:

```yaml
name: CI
on:
  push:
    branches: [main]
  pull_request:
permissions:
  contents: read
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0
        with:
          node-version: 24
      # With @clmrb/agent-perms in devDependencies (vendored copy: node src/cli.ts check).
      - run: corepack enable && pnpm install --frozen-lockfile
      - run: pnpm exec agent-perms --config permissions.toml check
      - run: pnpm test
```

The `check` step parses every target and compares permission sets with the
canonical file, so reformatting a generated block does not fail the build; a
semantic difference does.
