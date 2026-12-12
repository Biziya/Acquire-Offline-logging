/*
 * applyCellEdits and clearDocumentCells were rewritten for speed (a paste down
 * a whole column was O(rows × edits)). These tests run the current code and a
 * copy of the original algorithm on many random documents and edits, and
 * require the same result: the same issue (or none), the same rows, and the
 * same document object when nothing changes.
 */
import { describe, expect, it } from "vitest";
import { createSchemaRow } from "../src/types/rawLithoSchema";
import { createRawLithoDocument } from "../src/pages/RawLitho/rawLithoHelpers";
import {
  applyCellEdits,
  clearDocumentCells,
} from "../src/pages/RawLitho/rawLithoDocumentOperations";
import {
  getMissingRequiredFields,
  hasInvalidDepthRange,
  overlapsAnotherInterval,
} from "../src/pages/RawLitho/rawLithoValidation";
import { sortRowsByLithoFrom } from "../src/pages/RawLitho/rawLithoSorting";
import type { CellEdit, CellRef } from "../src/pages/RawLitho/rawLithoClipboard";
import type { RawLithoDocument, RawLithoRow, RowField } from "../src/types/domain";

/* ---- The original algorithm, kept as the reference ---- */

function referenceEditIssue(original: RawLithoRow, row: RawLithoRow, rows: RawLithoRow[]) {
  const missingBefore = getMissingRequiredFields(original);
  if (getMissingRequiredFields(row).some((field) => !missingBefore.includes(field)))
    return "missingRequiredFields";
  if (hasInvalidDepthRange(row)) return "invalidDepthRange";
  if (overlapsAnotherInterval(row, rows)) return "overlappingInterval";
  return null;
}

function referenceApply(document: RawLithoDocument, edits: CellEdit[]) {
  const rows = document.rows.map((row) =>
    edits
      .filter((edit) => edit.rowId === String(row.id))
      .reduce(
        (next, edit) =>
          next[edit.columnKey] === edit.value ? next : { ...next, [edit.columnKey]: edit.value },
        row,
      ),
  );
  let hasChanges = false;
  for (const [index, row] of rows.entries()) {
    const original = document.rows[index];
    if (!original || row === original) continue;
    const issue = referenceEditIssue(original, row, rows);
    if (issue) return { rows: document.rows, issue, changed: false };
    hasChanges = true;
  }
  return hasChanges
    ? { rows: sortRowsByLithoFrom(rows), issue: null, changed: true }
    : { rows: document.rows, issue: null, changed: false };
}

function referenceClear(document: RawLithoDocument, cells: readonly CellRef[]) {
  let hasChanges = false;
  const rows = document.rows.map((row) => {
    const fields = cells
      .filter((cell) => cell.rowId === String(row.id) && row[cell.columnKey] !== "")
      .map((cell) => cell.columnKey);
    if (fields.length === 0) return row;
    hasChanges = true;
    return { ...row, ...Object.fromEntries(fields.map((field) => [field, ""])) };
  });
  return hasChanges
    ? { rows: sortRowsByLithoFrom(rows), changed: true }
    : { rows: document.rows, changed: false };
}

/* ---- Random documents and edits (seeded, so failures reproduce) ---- */

function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

const FIELDS: RowField[] = ["lithoFrom", "lithoTo", "lithoCode", "colorCode", "redoxCode", "lithologyComments"];
const VALUES: Record<string, string[]> = {
  lithoFrom: ["0", "1", "2", "5", "5.0", "10", "12", "", "x"],
  lithoTo: ["1", "2", "5", "10", "10.00", "12", "20", "", "0"],
  lithoCode: ["0--", "01M", ""],
  colorCode: ["10G4/2", ""],
  redoxCode: ["Bl", ""],
  lithologyComments: ["", "clay", "sand  rich "],
};

function makeCase(seed: number) {
  const next = random(seed);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(next() * list.length)] as T;
  const rowCount = 1 + Math.floor(next() * 12);
  const rows = Array.from({ length: rowCount }, (_, index) => {
    const from = index * 2 + (next() < 0.2 ? 1 : 0);
    const to = from + (next() < 0.15 ? 0 : 2 + (next() < 0.2 ? 3 : 0));
    return {
      ...createSchemaRow(index + 1),
      lithoFrom: next() < 0.1 ? "" : String(from),
      lithoTo: next() < 0.1 ? "" : String(to),
      lithoCode: next() < 0.15 ? "" : "0--",
      colorCode: "10G4/2",
      redoxCode: next() < 0.1 ? "" : "Bl",
    };
  });
  const document = createRawLithoDocument({ project: "P", drillhole: "DH", rows });
  const editCount = Math.floor(next() * 10);
  const edits: CellEdit[] = Array.from({ length: editCount }, () => {
    const columnKey = pick(FIELDS);
    return {
      rowId: String(pick(document.rows).id),
      columnKey,
      value: pick(VALUES[columnKey] ?? [""]),
    };
  });
  return { document, edits };
}

describe("applyCellEdits gives the same result as the original algorithm", () => {
  it("on 3,000 random documents and edits", () => {
    let refused = 0;
    let applied = 0;
    for (let seed = 1; seed <= 3_000; seed += 1) {
      const { document, edits } = makeCase(seed);
      const expected = referenceApply(document, edits);
      const actual = applyCellEdits(document, edits);

      expect(actual.issue, `seed ${seed}`).toBe(expected.issue);
      expect(actual.document.rows, `seed ${seed}`).toEqual(expected.rows);
      if (!expected.changed) expect(actual.document, `seed ${seed}`).toBe(document);
      if (expected.issue) refused += 1;
      if (expected.changed) applied += 1;
    }
    // The random cases exercise both outcomes, not only one.
    expect(refused).toBeGreaterThan(150);
    expect(applied).toBeGreaterThan(150);
  });
});

describe("clearDocumentCells gives the same result as the original algorithm", () => {
  it("on 3,000 random documents and selections", () => {
    for (let seed = 1; seed <= 3_000; seed += 1) {
      const { document, edits } = makeCase(seed);
      const cells: CellRef[] = edits.map(({ rowId, columnKey }) => ({ rowId, columnKey }));
      const expected = referenceClear(document, cells);
      const actual = clearDocumentCells(document, cells);

      expect(actual.rows, `seed ${seed}`).toEqual(expected.rows);
      if (!expected.changed) expect(actual, `seed ${seed}`).toBe(document);
    }
  });
});
