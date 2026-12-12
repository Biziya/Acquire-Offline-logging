/*
 * Raw Litho behaviour that used to differ from Constraints.md (Phase 1 report,
 * V12–V14) and now follows it.
 */
import { describe, expect, it } from "vitest";
import { createSchemaRow } from "../src/types/rawLithoSchema";
import { createRawLithoDocument } from "../src/pages/RawLitho/rawLithoHelpers";
import {
  applyCellEdits,
  commitDepth,
} from "../src/pages/RawLitho/rawLithoDocumentOperations";
import { planPaste } from "../src/pages/RawLitho/rawLithoClipboard";
import { normalizeLookupCode } from "../src/components/dataTable/lookupOptions";
import type { RawLithoRow } from "../src/types/domain";

function row(id: number, values: Partial<RawLithoRow>): RawLithoRow {
  return { ...createSchemaRow(id), ...values };
}

const filled = { lithoCode: "0--", colorCode: "10G4/2", redoxCode: "Bl" };

function documentOf(rows: RawLithoRow[]) {
  return createRawLithoDocument({ project: "P", drillhole: "DH", rows });
}

describe("From equal to To (Constraints §3, §8)", () => {
  it("refuses a paste that makes From equal to To, changing nothing", () => {
    const document = documentOf([row(1, { ...filled, lithoFrom: "0", lithoTo: "10" })]);
    const result = applyCellEdits(document, [
      { rowId: "1", columnKey: "lithoTo", value: "0" },
    ]);

    expect(result.issue).toBe("invalidDepthRange");
    expect(result.document).toBe(document);
  });

  it("still refuses From above To", () => {
    const document = documentOf([row(1, { ...filled, lithoFrom: "5", lithoTo: "10" })]);
    expect(
      applyCellEdits(document, [{ rowId: "1", columnKey: "lithoTo", value: "2" }]).issue,
    ).toBe("invalidDepthRange");
  });

  it("asks for the toast when a typed depth leaves From equal to To", () => {
    const document = documentOf([row(1, { ...filled, lithoFrom: "12", lithoTo: "12" })]);
    expect(commitDepth(document, 1).inverted).toBe(true);
  });

  it("does not warn for a valid or half-filled interval", () => {
    expect(commitDepth(documentOf([row(1, { lithoFrom: "1", lithoTo: "2" })]), 1).inverted).toBe(false);
    expect(commitDepth(documentOf([row(1, { lithoFrom: "1", lithoTo: "" })]), 1).inverted).toBe(false);
  });
});

describe("spaces in a multi-cell paste (Constraints §6)", () => {
  const rows = [row(1, {}), row(2, {})];
  const lookupData = { lithoCode: [{ lithoCode: "26C" }] };
  const cells = [
    { rowId: "1", columnKey: "lithoCode" as const },
    { rowId: "2", columnKey: "lithoCode" as const },
  ];

  it("removes every space from a pasted code, then matches the list", () => {
    expect(planPaste(rows, cells, [["2 6c"]], lookupData)).toEqual({
      edits: cells.map((cell) => ({ ...cell, value: "26C" })),
    });
  });

  it("removes every space from a pasted depth", () => {
    const depthCells = cells.map((cell) => ({ ...cell, columnKey: "lithoFrom" as const }));
    expect(planPaste(rows, depthCells, [["1 2.5"]], lookupData)).toEqual({
      edits: depthCells.map((cell) => ({ ...cell, value: "12.5" })),
    });
  });

  it("keeps inner spaces in comments", () => {
    const commentCells = cells.map((cell) => ({
      ...cell,
      columnKey: "lithologyComments" as const,
    }));
    expect(planPaste(rows, commentCells, [["clay  rich "]], lookupData)).toEqual({
      edits: commentCells.map((cell) => ({ ...cell, value: "clay  rich " })),
    });
  });
});

describe("code matching ignores case the same way on every PC", () => {
  it("lower-cases without the PC's locale (a Turkish 'I' stays 'i')", () => {
    expect(normalizeLookupCode(" LIT ")).toBe("lit");
  });
});
