/*
 * Catches the two kinds of slow-down this app has had, without depending on
 * how fast the machine is. Run with `npm run perf:check`; CI runs it on
 * every push.
 *
 * 1. Work that compares every row with every row. Each operation below was
 *    like that once (a 5,000-row column paste took 5.4 s) and is linear now
 *    (docs/perf-baseline.md). At 20,000 rows the old code would take minutes
 *    and the current code takes well under half a second, so a limit of a few
 *    seconds catches it even on a CI machine 10× slower, and never fails by
 *    chance.
 *
 * 2. Upload Data reusing each record's problems between keystrokes (v1.0.0.9).
 *    Without the reuse, an edit plus validation costs as much as validating a
 *    freshly loaded file; with it, about 6%. Both are timed in the same run,
 *    so the machine's speed cancels out.
 *
 * Why not compare 2,500 rows with 20,000? Tried: memory effects alone make
 * object-heavy linear work grow 17–30× for 8× the rows, too close to the 64×
 * of quadratic work to tell them apart reliably.
 */
import { describe, expect, it } from "vitest";
import { normalizeRawLithoDocument } from "../src/pages/RawLitho/rawLithoHelpers";
import {
  canonicalizeLookupCodes,
  findOverlappingIntervalRowIds,
  hasInvalidLookupValues,
} from "../src/pages/RawLitho/rawLithoValidation";
import {
  applyCellEdits,
  clearDocumentCells,
} from "../src/pages/RawLitho/rawLithoDocumentOperations";
import { validateUploadDocument } from "../src/pages/UploadData/uploadDataValidation";
import { applyCellEdits as applyUploadEdits } from "../src/pages/UploadData/uploadDataDocument";
import type { LookupData, RawLithoDocument, RawLithoRow } from "../src/types/domain";
import { exportText, rawLithoLookupData, readyLookups } from "./documents";

const ROWS = 20_000;
const RUNS = 5;

/* Fastest of RUNS calls, after one warm-up: the least disturbed by other work. */
function fastest(run: () => unknown) {
  run();
  let best = Infinity;
  for (let index = 0; index < RUNS; index += 1) {
    const start = performance.now();
    run();
    best = Math.min(best, performance.now() - start);
  }
  return best;
}

function rawLitho(size: number) {
  return normalizeRawLithoDocument(JSON.parse(exportText(size))) as RawLithoDocument;
}

function upload(size: number) {
  return JSON.parse(exportText(size)) as { rows: Record<string, unknown>[] };
}

const wholeColumn = (document: RawLithoDocument) =>
  document.rows.map((row) => ({
    rowId: String(row.id),
    columnKey: "lithologyComments" as const,
    value: "pasted",
  }));

/* One interval spanning the whole hole: the worst case for an overlap check. */
const spanning = (document: RawLithoDocument): RawLithoRow[] => [
  { ...document.rows[0], lithoTo: String(document.rows.length) } as RawLithoRow,
  ...document.rows.slice(1),
];

function report(name: string, ms: number, limit: number) {
  console.log(`${name}: ${ms.toFixed(1)} ms (limit ${limit.toLocaleString("en")} ms)`);
}

// [operation, limit in ms at 20,000 rows]. Measured on a developer PC:
// paste 100–270, clear 30–110, overlap 2–14, validate 70–225. The old
// quadratic code took over a minute (paste) and 5.8 s (clear) there; each
// limit sits several times above today's worst and well below the old code.
const QUADRATIC_GUARDS: [name: string, limit: number, prepare: () => () => unknown][] = [
  ["Raw Litho: paste one value down a whole column", 3_000, () => {
    const document = rawLitho(ROWS);
    const edits = wholeColumn(document);
    return () => applyCellEdits(document, edits);
  }],
  ["Raw Litho: clear a whole column", 1_000, () => {
    const document = rawLitho(ROWS);
    const cells = wholeColumn(document);
    return () => clearDocumentCells(document, cells);
  }],
  ["Raw Litho: overlap check, one interval spans all", 1_000, () => {
    const rows = spanning(rawLitho(ROWS));
    return () => findOverlappingIntervalRowIds(rows);
  }],
  // Scanned every 300-code list per cell until v1.0.0.14: 2.5 s each.
  ["Raw Litho: lookup code check on Save", 250, () => {
    const document = rawLitho(ROWS);
    const lookupData = rawLithoLookupData(document.rows[0] ?? {}) as LookupData;
    return () => hasInvalidLookupValues(document.rows, lookupData);
  }],
  ["Raw Litho: respell codes as the list does, on import", 250, () => {
    const document = rawLitho(ROWS);
    const lookupData = rawLithoLookupData(document.rows[0] ?? {}) as LookupData;
    return () => canonicalizeLookupCodes(document.rows, lookupData);
  }],
  ["Upload Data: validate a loaded file", 3_000, () => {
    const document = upload(ROWS);
    const lookups = readyLookups(document.rows[0] ?? {});
    // A new lookups object each run: nothing is reused, as on a first load.
    return () => validateUploadDocument(document, { ...lookups });
  }],
];

describe(`no quadratic work at ${ROWS.toLocaleString("en")} rows`, () => {
  for (const [name, limit, prepare] of QUADRATIC_GUARDS) {
    it(name, () => {
      const ms = fastest(prepare());
      report(name, ms, limit);
      expect(ms, name).toBeLessThan(limit);
    });
  }
});

describe("Upload Data reuses record problems between keystrokes", () => {
  it("an edit plus validation costs under 40% of a full validation", () => {
    const loaded = upload(ROWS);
    const lookups = readyLookups(loaded.rows[0] ?? {});
    const full = fastest(() => validateUploadDocument(loaded, { ...lookups }));

    let document = loaded;
    let keystroke = 0;
    const edit = fastest(() => {
      keystroke += 1;
      document = applyUploadEdits(document, [
        { rowIndex: ROWS / 2, field: "lithologyComments", text: `k${keystroke}` },
      ]) as typeof document;
      return validateUploadDocument(document, lookups);
    });

    console.log(`full validation ${full.toFixed(1)} ms, edit + validation ${edit.toFixed(1)} ms (${Math.round((edit / full) * 100)}%)`);
    expect(edit / full).toBeLessThan(0.4);
  });
});
