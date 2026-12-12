# Performance baseline

Taken 2026-12-11, on v1.0.0.3, before any performance change. Every
optimisation in the refactor is measured against these numbers, and a change
that makes them worse needs a reason.

Machine: AMD Ryzen 7 250 (16 threads), 14 GB, Windows 11, Node 26.13.
Compare runs on the same machine only.

## Document operations

`cd frontend && npm run perf` (`perf/documentOperations.perf.ts`). The
documents are synthetic: every row is a valid, touching 1 m interval with
realistic codes. The figure is the median of 7 runs (3 for the paste), in ms.
Node, not a browser, so the figures show how cost grows rather than what a user
feels.

| Operation (median ms) | 1,000 | 5,000 | 20,000 |
| --- | ---: | ---: | ---: |
| JSON.parse of the export | 0.6 | 3.4 | 28.1 |
| import: JSON.parse + normalizeRawLithoDocument | 6.7 | 38.0 | 228.1 |
| export: normalize + JSON.stringify | 1.2 | 8.6 | 49.9 |
| Upload: validateUploadDocument (lookups unavailable) | 1.4 | 11.6 | 63.8 |
| Raw Litho: findOverlappingIntervalRowIds, touching rows | 0.2 | 1.2 | 8.7 |
| Raw Litho: findOverlappingIntervalRowIds, one row spans all | 0.1 | 1.7 | 11.4 |
| Raw Litho: applyCellEdits, column paste (1 edit per row) | 155.2 | 5,418.4 | not run |

What this says:

- **A paste down a whole column is the real hotspot.** `applyCellEdits` is
  O(rows × edits): 0.16 s at 1,000 rows and 5.4 s at 5,000. The UI freezes for
  that long. At 20,000 rows it would take minutes, so it is not run. Fix: group
  the edits by row id once (Phase 1 report, P3).
- **Upload validation runs on every edit:** 12 ms at 5,000 rows and 64 ms at
  20,000, plus the filter and a full re-render (P1, P2). It is noticeable only
  on very large files.
- **The overlap check is cheap,** even in its worst case (11 ms at 20,000
  rows). P4 is a clarity change, not a speed fix.
- **Import of a 20,000-row file** takes about 0.23 s on the main thread, so a
  Web Worker (P10) is not needed.

## Changes measured against this baseline

### v1.0.0.5: column paste and clear (P3)

`applyCellEdits` grouped the edits by row once and found overlaps in one pass,
and `clearDocumentCells` groups the cells by row. `tests/pasteEquivalence.test.ts`
compares the result with the original algorithm on 3,000 random cases each.
Same machine, two runs (ms):

| Operation | 1,000 | 5,000 | 20,000 |
| --- | ---: | ---: | ---: |
| applyCellEdits, column paste, before | 155.2 | 5,418.4 | not run (minutes) |
| applyCellEdits, column paste, after | 5.6 / 7.0 | 33.5 / 40.7 | 221.8 / 243.5 |
| clearDocumentCells, whole column, after | 0.7 / 1.0 | 5.7 / 5.0 | 51.2 / 54.9 |

About 150 times faster at 5,000 rows. A paste down a whole column no longer
freezes the page.

Timings on this machine vary by up to about 30% between runs (JSON.parse of
20,000 rows: 28 ms in the baseline, 17 ms later). Compare old and new code in
the same run before calling something a regression. Done this way for
`validateUploadDocument` after v1.0.0.4's new checks, the old and new versions
measured 45 / 43, 30 / 59 and 55 / 74 ms at 20,000 rows: no clear change.

## Bundle

`npx vite build` (all routes in one chunk; only Raw Extraction is lazy, and it
is off):

| File | Size | gzip |
| --- | ---: | ---: |
| `index-*.js` | 544.2 kB | 171.0 kB |
| `index-*.css` | 40.9 kB | 8.4 kB |

## Upload Data: one cell edit (v1.0.0.8)

One keystroke in a 5,000-record file, 45 records rendered. Measured in jsdom
(a throwaway test around `fireEvent.change` on `UploadDataTable`, with the
whole-file validation included), median of 40 edits, three runs each:

| | median | p90 |
| --- | ---: | ---: |
| before (every rendered record redrawn) | 65–77 ms | 83–106 ms |
| after (`UploadDataRow` memoized) | 9–10 ms | 13–14 ms |

jsdom is slower than a browser, so read the ratio, not the numbers. Most of
what is left is re-validating the whole file on each edit (plan step 9b).
`tests/uploadDataRowRenders.test.tsx` fails if an edit redraws other records.

## Upload Data: validation after one edit (v1.0.0.9)

`npm run perf`, median ms. "First run" passes a new lookups object, so
nothing is reused: it is what loading a file costs. "One cell edit" is what
the page does on each keystroke.

| Operation | 1,000 | 5,000 | 20,000 |
| --- | ---: | ---: | ---: |
| first run, lookups ready (before and after) | 3–4 | 15–20 | 109–117 |
| one cell edit, then validate: before | 4.7 | 17.2 | 122.5 |
| one cell edit, then validate: after | 0.2 | 0.7–0.9 | 10–11 |

What is left after an edit is the overlap sweep across the whole file
(sorted, O(n log n)) and building the status list.

## Raw Litho: one Tab press (v1.0.0.11)

A 200-row drillhole with 59 rows rendered, in jsdom. `fireEvent.keyDown`
Tab from Litho From to Litho To, median of 60 presses, three runs each:

| | median | style lookups per Tab |
| --- | ---: | ---: |
| before (every editable cell checked, twice) | 125–128 ms | 1,305 |
| after (current row, then the next row if needed) | 2.5–2.6 ms | under 60 |

jsdom's `getComputedStyle` is slower than a browser's, so read the ratio.
`tests/rawLithoKeyCost.test.tsx` fails if a key press checks the whole table
again.

## Raw Litho: lookup code checks (v1.0.0.14)

Save checks every code against its list, import respells codes as the list
writes them, and paste matches pasted codes. Each scanned the whole list for
every cell. Lists of 300 codes, the rows' code last; fastest of 5, ms:

| Operation | 1,000 | 5,000 | 20,000 |
| --- | ---: | ---: | ---: |
| Save check (`hasInvalidLookupValues`): before | 40 | 205 | 2,510 |
| Save check: after (one index per list) | 0.7 | 3.5 | 15–17 |
| Import respelling (`canonicalizeLookupCodes`): before | 40 | 209 | 2,511 |
| Import respelling: after | 0.7 | 2.5–3.5 | 10–11 |

`npm run perf:check` guards both at 20,000 rows (limit 250 ms; the old code
took 1.3–1.5 s there).

## Still to measure by hand (browser)

These need the real app in a browser with the backend and an AD login, so they
are not automated yet. Use React DevTools → Profiler, production build, and the
synthetic 1,000 / 5,000-row file from the script above.

1. Raw Litho: commit time of one keystroke in a cell, and of one ArrowDown.
2. Upload Data: the same, plus the time from file drop to the table showing.
3. Upload: request time for a 1,000-row file against the dev database
   (Network panel).
4. Database Viewer: time to show the largest drillhole.

Targets from the refactor brief: no visible lag while typing or scrolling at
1,000+ rows, and an upload in a few seconds for a normal drillhole.
