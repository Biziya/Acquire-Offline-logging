# Changelog

## v1.0.0.18

GitHub Actions CI removed, on request; the app is unchanged.

### Removed
- `.github/workflows/ci.yml`. Nothing runs the checks automatically any
  more: run `npm run check`, `npm run perf:check` and `dotnet test`
  locally before a pull request (`docs/review-checklist.md`). The checks
  themselves, their tests and their limits are unchanged. There was no CD:
  deploying stays manual, from `frontend/publish`.
- Mentions of CI in the README, the review checklist and code comments.
  Older entries below still mention CI; they describe what was true then.

## v1.0.0.17

The backend serves Swagger only in Development.

### Changed
- Swagger (`/swagger`, the API description and test page) was served in
  every environment, including on the server (IIS runs as Production), where
  it described every endpoint to anyone who could reach the site, before any
  AD group check. It is now on in Development only, like HTTPS redirection.
  Running the API locally is unchanged.

### Added
- `backend/BackendApi.Tests/SwaggerTests.cs`: Swagger answers in
  Development and not in Production or Staging (it answered everywhere
  before).

### Decided, no change
- Database Viewer, Raw Extraction (hidden behind its flag), the CORS address
  `http://10.27.27.140:5174`, the YAML settings and committing
  `frontend/publish` stay as they are.

## v1.0.0.16

A changed value shows in one screen update instead of two.

### Changed
- A dropdown cell (`LookupAutocomplete`) and the drillhole search
  (`RawLithoFilters`) reset their typed text when the saved value changes
  (a pick, paste, undo, another drillhole). That ran in an effect, so the
  screen first showed the old text and then updated again. The reset now
  happens while rendering, in the same update. The drillhole search also
  starts with the selected drillhole instead of filling it in one update
  later.
- Left as they are, after checking: the workspace fill of Project / Campaign
  (it changes the saved document, not only what is shown) and the selection
  clean-up in `useTableSelection` (cells of deleted rows must not come back
  when a filter is switched off).

### Added
- `tests/derivedState.test.tsx`: each of the two takes one screen update
  for a new value (two before).

## v1.0.0.15

The dropdown cell is split into smaller pieces. Nothing changes for the user.

### Changed
- `LookupAutocomplete.tsx` (518 → 406 lines) keeps the typing, opening and
  choosing. What it offers is now `lookupOptions.ts` (pure: the distinct
  codes of a list, and the ranked suggestions for typed text), and the open
  list is `LookupSuggestionList.tsx`. All three are in
  `components/dataTable/`.
- `normalizeLookupCode` moved from `pages/RawLitho/rawLithoValidation.ts`
  to `lookupOptions.ts`: the dropdown cell had its own copy of the same
  function.

### Added
- `tests/lookupOptions.test.ts`: which codes a list offers and how typed
  text is ranked (exact, starts with, contains; at most five).

## v1.0.0.14

Raw Litho Save, import and paste no longer scan each lookup list per cell.

### Changed
- Lookup codes are looked up in an index built once per list
  (`findListCode`, `isListedCode` in `rawLithoValidation.ts`) instead of
  scanning the list for every cell. With 300-code lists the Save check went
  from 205 to 3.5 ms at 5,000 rows and from 2.5 s to 15 ms at 20,000; import
  respelling the same (`docs/perf-baseline.md`). Paste uses the same index.
  The answers are unchanged: the first matching record still wins.
- `npm run perf:check` also guards the Save check and import respelling.

### Added
- `tests/lookupIndex.test.ts`: the index answers as the old scan did on
  4,200 random lookups, including duplicate codes in different cases, spaces,
  empty codes, numbers and null records.

## v1.0.0.13

Regression prevention (Phase 3 of the refactor); the app is unchanged.

### Added
- `npm run perf:check` (`perf/scaling.check.ts`), run by CI after
  `npm run check`. It fails when a heavy operation turns quadratic again
  (column paste and clear, the overlap check and Upload validation, each with
  a time limit at 20,000 rows far above today's and far below the old code)
  or when Upload Data stops reusing record checks between keystrokes (an edit
  plus validation must cost under 40% of a full validation in the same run).
  It was checked against the old code: the row-by-row clear took 5.8 s, and
  validation without reuse 92%. Comparing 2,500 with 20,000 rows was tried
  and dropped: memory effects alone made linear work grow 17–30×.
- `docs/review-checklist.md`: what to check before a pull request, from what
  went wrong during this refactor. Linked from the root README.

### Changed
- The synthetic perf documents moved to `perf/documents.ts`, shared by both
  perf files. `perf/` is now type-checked.

## v1.0.0.12

Repository tidy-up; the app is unchanged.

### Changed
- The three one-off SQL fix scripts (`UploadDataUsrDiagnose.sql`,
  `UploadDataUsrFix.sql`, `UploadDataUsrFix.Apply.sql`) moved from
  `backend/BackendApi/Sql/` to `ops/sql/` with their history, so
  `Sql/` holds only what the app needs (the upload procedure, permissions,
  impersonation). Nothing was deleted; `ops/sql/README.md` says what each
  was for.

## v1.0.0.11

Tab and the arrow keys in Raw Litho no longer slow down on a long drillhole.

### Changed
- A Tab or arrow move between cells checked whether every editable cell in
  the rendered table was visible (`getComputedStyle`), twice per key press:
  1,305 style lookups per Tab with 59 rows rendered. It now checks the
  current row, then the next rows only until one has an editable cell. One
  Tab: about 125 ms → 2.5 ms in jsdom (`docs/perf-baseline.md`). Where the
  caret goes is unchanged.
- Moving past the rendered rows found each candidate row by scanning every
  rendered row; it now looks them up once.
- `RawLithoTable.tsx` split: the table-edge keys (past the rendered rows,
  PageUp / PageDown, Shift + Tab at the start, adding from the last row) are
  `hooks/useRawLithoTableKeyboard.ts`, the bar under the table is
  `RawLithoTableFooter.tsx`. 717 → 526 lines.

### Added
- `tests/rawLithoKeyCost.test.tsx`: fails if one Tab checks more than about
  two rows.

## v1.0.0.10

`UploadData.tsx` is split into smaller pieces. Nothing changes for the user.

### Changed
- Pure helpers (record filter, summary text, file size, upload limit) moved
  to `uploadDataView.ts`.
- Loading the dropdown lists moved to `useUploadLookups.ts`, unchanged:
  server first, this PC's copy when the server fails.
- The search, Show filter and record count are `RecordsToolbar.tsx`.
- `UploadData.tsx`: 795 → 641 lines.

## v1.0.0.9

Upload Data re-checks only the edited record on each keystroke.

### Changed
- `validateUploadDocument` keeps each record's own problems per record
  object and per lookup lists, and reuses them while both are unchanged. An
  edit replaces the record object, so only that record is checked again.
  Overlaps are still found across the whole file every time. One edit plus
  validation: 17 → 0.8 ms at 5,000 records, 122 → 10 ms at 20,000
  (`docs/perf-baseline.md`). Loading a file costs the same as before.
- `npm run perf`: the full-validation rows now measure a first run, and a
  new row measures one cell edit followed by validation.

### Added
- `tests/uploadValidationReuse.test.ts`: after 2,400 random edits and
  deletes, the result always equals a fresh validation; new lookup lists
  re-check every record; earlier results are never changed.

## v1.0.0.8

Typing in an Upload Data cell no longer lags on large files.

### Changed
- Each Upload Data record is its own memoized component (`UploadDataRow.tsx`).
  An edit used to redraw every record in view twice: once for the keystroke
  and once more when the whole-file validation finished, because validation
  builds new issue arrays every run. Now only the edited record redraws, plus
  any record whose problems actually changed (issues are compared by content).
  One edit on a 5,000-record file: about 70 ms → 10 ms in jsdom
  (`docs/perf-baseline.md`).

### Added
- `tests/uploadDataRowRenders.test.tsx`: fails if one edit redraws other
  records.

## v1.0.0.7

The grid pieces both tables use now live in one place. Nothing changes for
the user: same keys, same paste, same look.

### Changed
- `LookupAutocomplete.tsx` and `tableNavigation.ts` moved from
  `pages/RawLitho/` to `components/dataTable/`. Upload Data used both but had
  to import them from the Raw Litho page, so a Raw Litho change could break
  Upload Data without anyone looking there.
- The clipboard parser (`parseClipboardText`, `isTabularClipboard`) moved
  out of `rawLithoClipboard.ts` into `components/dataTable/clipboardText.ts`.
  Upload Data now uses `isTabularClipboard` instead of its own copy.
- Raw Litho, Upload Data and Database Viewer share one column header
  (`ColumnHeaderCells`) and one virtual-scroll spacer (`SpacerRow`,
  `getVirtualWindow`) instead of three copies each.
- The selected and normal cell colours are `CELL_SELECTED` and `CELL_NORMAL`
  in `dataTableStyles.ts`, used by both editable tables.

## v1.0.0.6

Adding a Raw Litho row could leave the caret in the old cell on a busy PC,
and the UI tests failed at random in `npm run check`. Two causes, both fixed.

### Fixed
- Raw Litho: after Tab, ↓, F4 or Add row created a row, the caret could stay
  in the cell the key was pressed in instead of moving to the new row's Litho
  To (`Constraints.md` §7). React runs the effects of an earlier, non-urgent
  render before it renders the next update; when a key came before they had
  run, the focus effect ran once more with the old rows, found no new row and
  dropped the request. The request now waits for the render that has the row
  (`useRawLithoRowFocus.ts`). The retry cap for scrolling to a row now holds
  too: it was reset on every retry.
- Tests leaked unsaved Raw Litho edits into the next test. The autosave queue
  is shared by every test in a file; when a test ended while a save was
  running and a newer edit was staged, that edit was written after the next
  test had seeded its own draft, and the next test opened the previous test's
  rows (seen as a wrong cell value in `conditionalRules.test.tsx`).
  `tests/setup.ts` now waits for the queue to drain after every test.

### Added
- `tests/rawLithoRowFocus.test.tsx` and `tests/testIsolation.test.ts`
  reproduce each cause and fail without its fix.

## v1.0.0.5

A paste down a whole Raw Litho column no longer freezes the page. The app
accepts and refuses exactly the same pastes as before.

### Improved
- `applyCellEdits` (multi-cell paste) and `clearDocumentCells` (clearing a
  selection) group the cells by row once, and the paste finds overlaps in one
  pass. A whole-column paste at 5,000 rows went from 5.4 s to about 35 ms
  (`docs/perf-baseline.md`).
- Upload Data validation copies a row only when a code needs its list's
  spelling.

### Added
- `tests/pasteEquivalence.test.ts` compares both functions with the original
  algorithm on 3,000 random documents each.
- `npm run perf` also times clearing a whole column, and the paste at 20,000
  rows.

### Fixed
- `npm run perf` printed no table (the default reporter hides test output).

## v1.0.0.4

The Raw Litho page, the Upload Data page and the server now follow
`Constraints.md` and agree with each other (Phase 2, steps 5–7). Some files
that uploaded before are now refused; see "Changed".

### Changed (behaviour)
- **Server checks the conditional rules** (OM Facies, OM, CA, OX). Until now
  a file posted straight to the API skipped them.
- **Crossing intervals block an upload** (0–10 and 5–12), not only the same
  interval twice. Both records are marked, on the page and in the server's
  error list.
- **Codes ignore case for the rules too:** `01m` counts as `01M`, on the page
  and the server. Before, the page let `01m` skip rule 1.
- **Server:** refuses `+5` as a depth; checks Granulo and Hardness against
  0–9; ignores spaces around a code; skips the code check for a list that
  comes back empty (as the page does) instead of refusing every code.
- **Upload Data page:** shows the database limits the server already enforced
  (project ≤ 10, drillhole ≤ 20, code ≤ 20, comments ≤ 254 characters, at most
  2 decimals). A bad campaign or timestamp is now a warning (neither is
  stored), and a row `id` is not checked.
- **Raw Litho:** a paste that makes From equal To is refused, and typing it
  shows the "From must be less than To" toast. A multi-cell paste removes
  spaces from codes and depths (`2 6C` → `26C`). Code matching no longer
  depends on the PC's language settings.

### Added
- `shared/validation-fixtures/upload-cases.json`: 34 cases run by both the
  frontend (`tests/validationFixtures.test.ts`) and the backend
  (`UploadDataValidatorFixtureTests`). A rule change updates this file.
- `ConditionalRules.cs`.

### Docs
- `Constraints.md` §3, §6 and §10, the backend README and both page READMEs.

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
