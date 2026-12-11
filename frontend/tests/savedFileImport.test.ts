/*
 * Geologists keep exported JSON files on disk and open them again months
 * later, in Raw Litho (Import) or in Upload Data. These tests pin what happens
 * to real files of that format, so a refactor of the import, export or
 * validation code cannot silently drop or change logged data.
 *
 * fixtures/GTZO_0001_1.json is a real export (31 depth-only rows).
 * fixtures/raw-litho-export-filled.json has the same layout with codes,
 * comments, numeric depths and rows out of order.
 */
import { describe, expect, it } from "vitest";
import realExportText from "./fixtures/GTZO_0001_1.json?raw";
import filledExportText from "./fixtures/raw-litho-export-filled.json?raw";
import {
  normalizeRawLithoDocument,
  readRawLithoImport,
} from "../src/pages/RawLitho/rawLithoHelpers";
import { columns } from "../src/types/rawLithoSchema";
import { serializeDocument } from "../src/pages/UploadData/uploadDataDocument";
import {
  validateUploadDocument,
  type UploadLookups,
} from "../src/pages/UploadData/uploadDataValidation";

type SavedRow = Record<string, unknown>;
const FIELDS = columns.map((column) => column.key);
const unavailable: UploadLookups = { records: {}, state: {} };

const importText = (text: string, name = "saved.json") =>
  readRawLithoImport(new File([text], name, { type: "application/json" }));

/* What a field holds after import: text, trimmed, except the comment fields. */
function expectedValue(field: string, value: unknown) {
  if (field === "lithologicalDescription") return value;
  if (field === "lithologyComments") return String(value).trimStart();
  return String(value).trim();
}

function byId(rows: readonly SavedRow[]) {
  return new Map(rows.map((row) => [String(row.id), row]));
}

describe("a saved Raw Litho export, imported into Raw Litho", () => {
  it.each([
    ["the real GTZO_0001_1 export", realExportText],
    ["a filled export", filledExportText],
  ])("keeps every row and every value of %s", async (_, text) => {
    const original = JSON.parse(text) as { rows: SavedRow[] } & SavedRow;
    const imported = await importText(text);

    expect(imported.project).toBe(original.project);
    expect(imported.campaign).toBe(original.campaign);
    expect(imported.drillhole).toBe(original.drillhole);
    expect(imported.created_at).toBe(original.created_at);
    expect(imported.rows).toHaveLength(original.rows.length);

    const importedById = byId(imported.rows as unknown as SavedRow[]);
    for (const row of original.rows) {
      const importedRow = importedById.get(String(row.id));
      expect(importedRow, `row id ${String(row.id)}`).toBeDefined();
      for (const field of FIELDS) {
        expect(importedRow?.[field], `row ${String(row.id)} ${field}`).toBe(
          expectedValue(field, row[field]),
        );
      }
    }
  });

  it("sorts rows by Litho From, comparing depths as numbers", async () => {
    const imported = await importText(filledExportText);
    expect(imported.rows.map((row) => row.lithoFrom)).toEqual(["0", "5", "12.5"]);

    const real = await importText(realExportText);
    const froms = real.rows.map((row) => Number(row.lithoFrom));
    expect(froms).toEqual([...froms].sort((a, b) => a - b));
  });

  it("keeps the creator of the file", async () => {
    const imported = await importText(filledExportText);
    expect(imported.created_by).toBe("ORANO\\geologist");
  });

  it("exports what it imported, and the export imports back unchanged", async () => {
    const imported = await importText(filledExportText);
    // exportRawLithoSnapshot writes exactly this JSON to the downloaded file.
    const exportedText = JSON.stringify(normalizeRawLithoDocument(imported), null, 2);
    const reimported = await importText(exportedText);

    expect(reimported.rows).toEqual(imported.rows);
    expect(reimported.project).toBe(imported.project);
    expect(reimported.created_by).toBe(imported.created_by);
  });
});

describe("a saved Raw Litho export, opened in Upload Data", () => {
  it("sends the file content unchanged when nothing is edited", () => {
    for (const text of [realExportText, filledExportText]) {
      const document = JSON.parse(text) as Record<string, unknown>;
      expect(JSON.parse(serializeDocument(document))).toEqual(JSON.parse(text));
    }
  });

  it("blocks only the real export's unfinished last row; empty codes are warnings", () => {
    // The file ends with a row still being logged: From 31, To empty.
    const document = JSON.parse(realExportText) as Record<string, unknown>;
    const result = validateUploadDocument(document, unavailable);

    expect(result.hasBlockingErrors).toBe(true);
    expect(result.counts).toEqual({ total: 31, valid: 0, warning: 30, error: 1 });
    expect(result.rowStatus.at(-1)).toBe("error");
  });

  it("accepts the filled export as valid when lookups cannot be checked", () => {
    const document = JSON.parse(filledExportText) as Record<string, unknown>;
    const result = validateUploadDocument(document, unavailable);

    expect(result.hasBlockingErrors).toBe(false);
    expect(result.counts.error).toBe(0);
    expect(result.counts.total).toBe(3);
  });
});
