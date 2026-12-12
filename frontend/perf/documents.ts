import { RAW_LITHO_LOOKUPS } from "../src/services/rawLithoLookupConfig";

/*
 * Synthetic documents for the perf files: every row is a valid, touching 1 m
 * interval with realistic codes, so timings measure the normal path.
 */

/* A Raw Litho export (the JSON text) with `rowCount` rows. */
export function exportText(rowCount: number) {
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

/* Every server list holds the codes the synthetic rows use, plus filler. */
export function readyLookups(row: Record<string, unknown>) {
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

/*
 * Raw Litho's lookup lists: 300 codes each, the synthetic rows' code last, so
 * a list scan would be at its slowest.
 */
export function rawLithoLookupData(row: Record<string, unknown>) {
  return Object.fromEntries(
    RAW_LITHO_LOOKUPS.map((lookup) => [
      lookup.fieldKey,
      [
        ...Array.from({ length: 299 }, (_, index) => ({ [lookup.codeProperty]: `C${index}` })),
        { [lookup.codeProperty]: String(row[lookup.fieldKey] || "X") },
      ],
    ]),
  );
}
