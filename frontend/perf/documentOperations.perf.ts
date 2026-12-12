/*
 * Baseline timings for the heavy document operations, on synthetic documents
 * of 1,000 / 5,000 / 20,000 rows. Run with `npm run perf`; the table it prints
 * is recorded in docs/perf-baseline.md. Not part of `npm run check`.
 *
 * Every row is a valid, touching 1 m interval with realistic codes, so the
 * numbers measure the normal path, not error reporting. Each operation runs
 * a few times and the median is reported.
 */
import { afterAll, it } from "vitest";
import { normalizeRawLithoDocument } from "../src/pages/RawLitho/rawLithoHelpers";
import { findOverlappingIntervalRowIds } from "../src/pages/RawLitho/rawLithoValidation";
import {
  applyCellEdits,
  clearDocumentCells,
} from "../src/pages/RawLitho/rawLithoDocumentOperations";
import { validateUploadDocument } from "../src/pages/UploadData/uploadDataValidation";
import { applyCellEdits as applyUploadEdits } from "../src/pages/UploadData/uploadDataDocument";
import { RAW_LITHO_LOOKUPS } from "../src/services/rawLithoLookupConfig";
import type { RawLithoDocument, RawLithoRow } from "../src/types/domain";

const SIZES = [1_000, 5_000, 20_000];
const RUNS = 7;
const results: { operation: string; rows: number; ms: number }[] = [];

function exportText(rowCount: number) {
  const rows = Array.from({ length: rowCount }, (_, index) => ({
    id: index + 1,
    extractionType: "",
    corePass: String(Math.floor(index / 3) + 1),
    recoveryStart: "",
    recoveryEnd: "",
    coreEnd: "",
    lithoFrom: String(index),
    lithoTo: String(index + 1),
    lithoCode: "0-C",
    colorCode: "10G4/2",
    ca: "1",
    om: "",
    omFacies: "",
    py: "",
    ox: "2",
    sedim: "1",
    redoxCode: "O",
    granulo: "3",
    hardness: "5",
    lithologyComments: index % 10 === 0 ? "sandy clay with carbonate nodules" : "",
    lithologicalDescription: "",
  }));
  return JSON.stringify(
    {
      project: "ZOOVCH",
      campaign: "2015",
      drillhole: "GTZO_PERF",
      created_at: "2026-08-06T09:30:08.273Z",
      modified_at: "2026-08-06T09:32:29.045Z",
      rows,
    },
    null,
    2,
  );
}

/* Median wall time of `run`, after one warm-up call. */
function time(operation: string, rows: number, run: () => unknown, runs = RUNS) {
  run();
  const samples: number[] = [];
  for (let index = 0; index < runs; index += 1) {
    const start = performance.now();
    run();
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  results.push({ operation, rows, ms: samples[Math.floor(samples.length / 2)] ?? 0 });
}

const unavailable = { records: {}, state: {} };

/* Every server list holds the codes the synthetic rows use, plus filler. */
function readyLookups(row: Record<string, unknown>) {
  return {
    records: Object.fromEntries(
      RAW_LITHO_LOOKUPS.map((lookup) => [
        lookup.fieldKey,
        [
          { [lookup.codeProperty]: String(row[lookup.fieldKey] || "X") },
          ...Array.from({ length: 50 }, (_, index) => ({ [lookup.codeProperty]: `C${index}` })),
        ],
      ]),
    ),
    state: Object.fromEntries(RAW_LITHO_LOOKUPS.map((lookup) => [lookup.fieldKey, "ready"])),
  };
}

for (const size of SIZES) {
  it(`${size} rows`, () => {
    const text = exportText(size);
    const document = normalizeRawLithoDocument(JSON.parse(text)) as RawLithoDocument;
    const uploadDocument = JSON.parse(text) as Record<string, unknown>;
    // One interval spanning the whole hole: the worst case for the overlap check.
    const spanning = [
      { ...document.rows[0], lithoTo: String(size) },
      ...document.rows.slice(1),
    ] as RawLithoRow[];

    time("JSON.parse of the export", size, () => JSON.parse(text));
    time("import: JSON.parse + normalizeRawLithoDocument", size, () =>
      normalizeRawLithoDocument(JSON.parse(text)),
    );
    time("export: normalize + JSON.stringify", size, () =>
      JSON.stringify(normalizeRawLithoDocument(document), null, 2),
    );
    // A new lookups object each run: nothing is reused, as on a file's first load.
    time("Upload: validateUploadDocument, first run (lookups unavailable)", size, () =>
      validateUploadDocument(uploadDocument, { ...unavailable }),
    );
    const ready = readyLookups((uploadDocument.rows as Record<string, unknown>[])[0] ?? {});
    time("Upload: validateUploadDocument, first run (lookups ready)", size, () =>
      validateUploadDocument(uploadDocument, { ...ready }),
    );
    // What the page does on each keystroke: one record changed, then validate.
    let edited = uploadDocument;
    let keystroke = 0;
    time("Upload: one cell edit, then validateUploadDocument (lookups ready)", size, () => {
      keystroke += 1;
      edited = applyUploadEdits(edited, [
        { rowIndex: Math.floor(size / 2), field: "lithologyComments", text: `k${keystroke}` },
      ]);
      return validateUploadDocument(edited, ready);
    });
    time("Raw Litho: findOverlappingIntervalRowIds, touching rows", size, () =>
      findOverlappingIntervalRowIds(document.rows),
    );
    time("Raw Litho: findOverlappingIntervalRowIds, one row spans all", size, () =>
      findOverlappingIntervalRowIds(spanning),
    );

    const columnPaste = document.rows.map((row) => ({
      rowId: String(row.id),
      columnKey: "lithologyComments" as const,
      value: "pasted",
    }));
    time("Raw Litho: applyCellEdits, column paste (1 edit per row)", size, () =>
      applyCellEdits(document, columnPaste),
    );
    time("Raw Litho: clearDocumentCells, whole column", size, () =>
      clearDocumentCells(document, columnPaste),
    );
  });
}

afterAll(() => {
  const operations = [...new Set(results.map((result) => result.operation))];
  const lines = [
    `| Operation (median ms) | ${SIZES.map((size) => size.toLocaleString("en")).join(" | ")} |`,
    `| --- | ${SIZES.map(() => "---:").join(" | ")} |`,
    ...operations.map((operation) => {
      const cells = SIZES.map((size) => {
        const found = results.find((r) => r.operation === operation && r.rows === size);
        return found ? found.ms.toFixed(1) : "–";
      });
      return `| ${operation} | ${cells.join(" | ")} |`;
    }),
  ];
  console.log(`\n${lines.join("\n")}\n`);
});
