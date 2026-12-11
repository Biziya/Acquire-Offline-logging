# Changelog

## v1.0.0.2

Refactor groundwork (Phase 2: CI and dead-code removal). The app behaves as
before.

### Added
- CI: `.github/workflows/ci.yml` runs `npm run check` and the backend xUnit
  tests on every push and pull request.

### Fixed
- `tests/yamlConfig.test.ts` failed on Windows checkouts (CRLF line endings),
  so `npm run check` was red on a clean tree.
- Two keyboard tests (`keyboard.test.tsx`: ArrowDown add from a dropdown, Tab
  add after a lookup) failed at random under `npm run check`. The test setup
  now waits up to 3 s instead of 1 s for async assertions.

### Removed
- Raw Litho wrappers `getRowRange` and `getFullySelectedRowIds` (only the
  tests used them; the tests now call the shared `tableSelection` helpers) and
  the `formatRowNumbers` re-export from `rawLithoClipboard.ts`.
- `isRestoringSession` from the draft-persistence hook's return value (no
  reader; the hook still uses it internally).
- The `export` keyword on 7 names only used inside their own file.

## v1.0.0.1

Cleanup release. Apart from the two items below, the app behaves as before.

- The sidebar shows the version from `src/config/version.ts` (`v1.0.0.1`).
  `package.json` stays at `1.0.0`, because npm needs 3-part semver.
- The Raw Extraction page is hidden by default. Set
  `VITE_ENABLE_RAW_EXTRACTION=true` in `.env.local` to show it. Its code is
  kept and is only built when the flag is on.

### Removed
- Unused code: `DANGER_BUTTON`, the Raw Litho `getCellRange` wrapper, and the
  `isSameCell` re-export.
- Unused Vite template images (`hero.png`, `react.svg`, `vite.svg`).
- The `export` keyword on 19 names that are only used inside their own file.
- The build-time `__APP_VERSION__` injection (`appVersion.ts`,
  `appVersion.d.ts`).

### Improved
- `src/config/env.ts` reads every runtime `VITE_*` variable, with types and
  defaults. `src/vite-env.d.ts` types `import.meta.env`.
- Explicit return types on the exported API helpers.
- `npm run lint` no longer lints the committed build in `publish/`, so it
  passes.
