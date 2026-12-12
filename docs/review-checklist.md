# Review checklist

Go through this before opening or merging a pull request. Each item is
something that went wrong, or nearly did, during the 2026 refactor
(v1.0.0.2–v1.0.0.13).

## Never changed without asking first

- The SQL schema, the stored procedure `dbo.insertAcQuireOfflineBek` and its
  parameters, and the permission scripts in `backend/BackendApi/Sql/`.
- The `/api/*` endpoints and the shape of what they send and receive.
- The exported JSON format: every older export must still import
  (`frontend/tests/fixtures/GTZO_0001_1.json`, `tests/savedFileImport.test.ts`).
- Windows / AD authentication and the IIS setup.
- The rules in `Constraints.md`. How a rule is implemented may change; the
  rule itself only with the owner's agreement.

## Table rules

- [ ] A change to what Raw Litho or Upload Data accepts updates
      `Constraints.md` in the same pull request.
- [ ] Raw Litho, Upload Data and the server still agree: a new or changed rule
      gets a case in `shared/validation-fixtures/upload-cases.json`, which
      both Vitest and xUnit run.

## Data safety

- [ ] Nothing can lose a draft in IndexedDB or a saved JSON file. A change to
      saving, loading or importing comes with a test that reloads the data.
- [ ] The pages still work offline in an open tab: no page, list or code that
      editing needs is fetched only when first used (v1.0.0.12 measured lazy
      pages and kept them out for this reason).

## Speed

- [ ] Nothing new runs over every row for every row, or over every cell on
      each key press. `npm run perf:check` fails when a known
      heavy operation turns quadratic again.
- [ ] Per-keystroke work stays per record: `UploadDataRow` is memoized (its
      callbacks must keep their identity) and Upload validation reuses each
      record's problems. `tests/uploadDataRowRenders.test.tsx`,
      `tests/rawLithoKeyCost.test.tsx` and `perf/scaling.check.ts` guard these.
- [ ] A speed claim in a pull request gives before and after numbers from the
      same machine (`npm run perf`, `docs/perf-baseline.md`).

## Tests

- [ ] A fix comes with a test that fails without it (run the test on the old
      code once).
- [ ] A flaky UI test is a race to find, not a timeout to raise.
- [ ] `npm run check`, `dotnet test` and `npm run perf:check` pass locally.
      Nothing runs them automatically: run all three before a pull request.

## Housekeeping

- [ ] The 4-part version in `frontend/src/config/version.ts` is bumped, with a
      CHANGELOG entry, and the version in `tests/metadataAndToast.test.tsx`.
- [ ] Moved or renamed files: search the whole repository, including
      `.csproj` paths written with backslashes, READMEs and `Constraints.md`.
      A stale copy in `bin/` can hide a broken path locally: build clean.
- [ ] Windows line endings (CRLF): text matching in scripts and tests accepts
      `\r\n` (for example `/\r?\n/`).
- [ ] The commit message says why, not only what.
