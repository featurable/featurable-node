# Contributing

Thanks for your interest in improving the Featurable Node.js SDK!

## Getting started

This project uses [pnpm](https://pnpm.io/).

```bash
pnpm install
```

## Common tasks

| Command              | Description                                      |
| -------------------- | ------------------------------------------------ |
| `pnpm build`         | Bundle the library to `dist/` (ESM + CJS + d.ts) |
| `pnpm dev`           | Rebuild on change                                |
| `pnpm test`          | Run the test suite once                          |
| `pnpm test:watch`    | Run tests in watch mode                          |
| `pnpm test:coverage` | Run tests with coverage                          |
| `pnpm lint`          | Lint with ESLint                                 |
| `pnpm typecheck`     | Type-check with `tsc`                            |
| `pnpm format`        | Format with Prettier                             |
| `pnpm check`         | Run format check, lint, typecheck, and tests     |

## Before opening a pull request

1. Add or update tests for your change.
2. Run `pnpm check` and make sure it passes.
3. Add a note to `CHANGELOG.md` under `[Unreleased]`.

## Releasing

Maintainers publish by creating a GitHub Release with a `vX.Y.Z` tag. The
`release` workflow builds, tests, and publishes the package to npm with
provenance.
