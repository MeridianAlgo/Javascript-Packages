# Contributing to MeridianAlgo

Bug reports, fixes and new models are welcome. This page covers how to get set up, what a good change looks like, and how releases work.

## Setup

```bash
git clone https://github.com/<you>/Javascript-Packages.git
cd Javascript-Packages
npm ci
npm run check   # lint + typecheck + tests
```

Node 20 or newer is recommended for development (`.nvmrc` pins 22). The published package supports Node 18 and up, and CI tests 18, 20, 22 and 24.

| Command | What it does |
| --- | --- |
| `npm run build` | Compile `src/` to `dist/` |
| `npm test` | Run the Jest suite |
| `npm run test:coverage` | Tests with a coverage report in `coverage/` |
| `npm run typecheck` | Type-check `src/`, `tests/` and `examples/` |
| `npm run lint` / `lint:fix` | ESLint |
| `npm run check` | Everything CI checks |
| `npm run example:<name>` | Run an example from `examples/` |

## Making a change

1. Branch from `main`.
2. Put code in the matching module under `src/` and export it from that module's `index.ts`. If it should be importable from `meridianalgo` directly, make sure `src/index.ts` re-exports it.
3. Add tests in `tests/<topic>.test.ts`. Only files ending in `.test.ts` are run.
4. Document public functions with a short JSDoc comment and update the relevant page in `docs/`.
5. Add a line to `CHANGELOG.md` under an `Unreleased` heading (or the next version).
6. Run `npm run check` and open a pull request.

## Tests for numerical code

Test against values that come from somewhere other than the code under test:

- closed-form results (put-call parity, in-out barrier parity, a constant series has zero volatility),
- published examples (Excel documentation, textbook tables, the original paper),
- an independent slow implementation (for example, recompute a rolling window naively and compare).

State the source in a comment next to the expected value. Use seeded generators (`mulberry32`, `normalRng`) for anything random so tests are reproducible.

## Style

- TypeScript, no new runtime dependencies without discussion.
- Functions that take series accept `readonly number[]` and return new arrays.
- Rolling outputs are the same length as the input, padded with `NaN`.
- Throw `RangeError` or a `MeridianError` subclass with a message that says what was wrong, rather than returning `NaN` silently for invalid arguments.

## Releasing (maintainers)

Releases are automated by `.github/workflows/release.yml`:

1. Move the `Unreleased` changelog entries under a new `## [X.Y.Z] - YYYY-MM-DD` heading.
2. Bump `version` in `package.json` (and `package-lock.json`, via `npm version X.Y.Z --no-git-tag-version`).
3. Merge to `main`.

The workflow notices that the version is not on npm yet, runs the tests, publishes with a provenance attestation, tags the commit `vX.Y.Z` and creates a GitHub release from the changelog section. If a step fails, fix the cause and re-run the workflow from the Actions tab; steps that already succeeded are skipped.

npm publishing uses trusted publishing (OIDC) when it is configured for the package on npmjs.com, and falls back to an `NPM_TOKEN` repository secret otherwise.

## Code of conduct

See [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md). By contributing you agree that your work is released under the MIT License.
