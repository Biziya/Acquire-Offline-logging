# Changelog

## v1.0.0.3

Safety net before the refactor (Phase 2, steps 0, 2 and 4). The app behaves as
before.

### Added
- Tests: `savedFileImport.test.ts` imports a real saved export
  (`tests/fixtures/GTZO_0001_1.json`, moved from `src/other/`) and a filled one
  into Raw Litho and Upload Data, and checks that nothing is lost.
  `uploadDataKeyboard.test.tsx` adds 12 tests for the Upload Data grid's
  arrows, Tab, copy, paste and Escape.
- `npm run perf` (`perf/documentOperations.perf.ts`, `vitest.perf.config.ts`)
  times import, export, validation, overlap and paste at 1,000 / 5,000 /
  20,000 rows. The first results are in `docs/perf-baseline.md`. It is not
  part of `npm run check`.

### Docs
- `backend/BackendApi/README.md`, Upload Data: lists every check the server
  really makes (project ≤10, codes ≤20, comments ≤254, negative depths, more
  than 2 decimals, unknown codes, overlapping intervals). 50 errors are listed,
  not 20. Twelve attributes are stored, `omFacies` and `py` included. The
  conditional rules are not checked by the server.
- Data Viewer: `omFacies` and `py` are stored but not shown (no `NAME`
  mapping), not "not stored".
- `uploadDataValidation.ts` header: no longer claims the backend rejects the
  campaign, timestamp and id checks, or that Raw Litho tolerates an empty
  required field.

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
  now waits up to 3 s instead of 1 s for async assertions (10 s from v1.0.0.3).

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
