# AGENTS.md

Guidelines for LLM coding agents working in this repository.

## Project

`fail-on-console` is a test setup utility. It intercepts `console` methods and `process.stdout`/`process.stderr` writes during tests and fails any test that produces unexpected output. The public API is three functions exported from `src/index.ts`: `setupConsole`, `allowConsole`, and `allowStream`.

## Commands

```sh
pnpm run build        # type-check then compile to lib/
pnpm run test         # run Vitest then Jest (required to pass before review)
pnpm run test:vitest  # Vitest only
pnpm run test:jest    # Jest only
pnpm run verify       # full CI gate: format, unused, build, test
```

Use `pnpm node` / `pnpm run` — never `node` directly. pnpm manages the Node runtime via `devEngines`.

## Testing

**Guiding principle:** tests exist to protect the public contract, not to document internal mechanics. Every test must be traceable to something a consumer of this package would actually observe.

- **Vitest** (primary) and **Jest** (compatibility target) — the same source tests run under both runners.
- Vitest config: `vitest.config.mts`. Jest config: `jest.config.mts`.
- The test suite is split into four named projects: `core`, `assert`, `formatting`, `validation`. `core` uses `src/__fixtures__/setup.ts` as its setup file; the others call `setupConsole()` themselves because each needs isolated global state.
- `globals: true` is set in the Vitest config. Do not add explicit imports for `describe`, `it`, `expect`, etc.

**What to test:**

- Behavior observable from outside: does a console call cause a test to fail? Does an allow rule suppress it? Does scope isolation hold?
- The public API surface: `setupConsole`, `allowConsole`, `allowStream`, and their option types.
- Error messages thrown for invalid configuration — these are part of the contract.
- Interaction contracts: rule scoping (describe block vs. inline vs. sibling), matcher types (string, regex, predicate, array), stream/method isolation.

**What not to test:**

- Internal modules directly: `captureConsole`, `defaultFormat`, etc. Test their effects through the public API instead.
- How something is built — only what it does. For example: do not test that `captureConsole` replaces a property descriptor. Do test that an unexpected `console.warn` call fails the enclosing test.
- Implementation details of formatting internals. Test that a consumer-visible message is correctly formatted end-to-end, not that a specific internal step ran.

**Test naming:** `describe` + `it` blocks must form a readable sentence when joined. Always start `it` with `"should"`.

```ts
describe("console method monitoring", function () {
    it("should pass when console.warn is called with an allowed message", ...);
    it("should fail the test when an un-allowed console error occurs", ...);
});
// reads as: "console method monitoring should pass when..."
```

**Intentional test failures:** use `it.fails?.()` (the `?.` handles runners that don't support it) to assert that a specific call causes a test failure. This is the canonical pattern in this codebase for proving that an un-allowed console call propagates as a test error.

**Suite isolation:** suites that call `setupConsole()` themselves (`assert.test.ts`, `formatting.test.ts`, `validation.test.ts`) must remain excluded from the `core` project in both `vitest.config.mts` and `jest.config.mts`. `setupConsole()` can only be called once per global scope.

## Release process

Versioning follows [Conventional Commits](https://www.conventionalcommits.org/). Commit messages drive the release-please automation and determine the version bump.

**Commit message rules:**

- No scope. Use `fix: description`, never `fix(scope): description`. Scope adds noise without mechanical value.
- No body unless the diff genuinely does not speak for itself. When in doubt, omit it.

| Commit type               | Version bump |
| ------------------------- | ------------ |
| `fix:` type               | patch        |
| `feat:` type              | minor        |
| `BREAKING CHANGE:` footer | major        |

**Automated steps (CI handles these):**

1. On every push to `main`, `beta`, or `alpha`, the CI workflow runs release-please using the branch-specific config (`.github/release-please-config.<branch>.json`).
2. Release-please opens or updates a `chore: release <version>` PR that bumps `package.json`, updates `CHANGELOG.md`, and advances `.github/release-please-manifest.json`.
3. When that PR is merged, release-please creates a GitHub release and git tag.

**Manual step (human only):**

4. After the release tag is created, a human publishes to the registry:
    ```sh
    pnpm run verify   # confirm everything passes and build the lib folder on the release commit
    pnpm login
    pnpm publish
    ```

**Prerelease channels:** `beta` and `alpha` branches produce prerelease versions (e.g. `1.6.0-beta.1`). Their release-please configs set `"prerelease": true` with the corresponding `"prerelease-type"`.

Do not modify `package.json` version, `CHANGELOG.md`, or `.github/release-please-manifest.json` manually. Those files are owned by release-please.

## Code style

- TypeScript strict mode. No `any` unless testing invalid inputs via `@ts-expect-error`.
- Avoid `as`. It lets you lie to the compiler and produces false negatives. Last resort only.
- Never set `skipLibCheck: true`. It masks broken declarations by collapsing them into `any` or `unknown`. Declaration errors must be visible.
- No comments explaining what code does. A comment is warranted only for a non-obvious invariant or a workaround for a specific runtime behavior.
- No unused exports. `knip` enforces this — run `pnpm run unused:check` before committing.
- Prettier handles formatting — run `pnpm run format` to apply.
