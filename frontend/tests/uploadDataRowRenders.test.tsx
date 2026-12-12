/*
 * An edit in the Upload Data grid redraws only the record it changed.
 *
 * Every keystroke used to redraw every rendered record twice: once for the
 * edit, once more when the deferred validation of the whole file finished
 * (validation builds new issue arrays every run). With 30+ records in view
 * and a dropdown in most cells, that made typing lag on large files.
 *
 * Renders are counted on the dropdown cell, which every record has several of.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import UploadDataTable from "../src/pages/UploadData/UploadDataTable";
import { applyCellEdits, type CellEdit } from "../src/pages/UploadData/uploadDataDocument";
import {
  validateUploadDocument,
  type UploadLookups,
} from "../src/pages/UploadData/uploadDataValidation";
import { stubDesktopViewport } from "./viewport";

const renders = vi.hoisted(() => new Map<number, number>());

vi.mock("../src/components/dataTable/LookupAutocomplete", () => ({
  default: ({ rowIndex }: { rowIndex: number }) => {
    renders.set(rowIndex, (renders.get(rowIndex) ?? 0) + 1);
    return <span />;
  },
}));

stubDesktopViewport();

const LOOKUPS: UploadLookups = { records: {}, state: {} };

function makeDocument(count: number) {
  return {
    project: "P1",
    campaign: "C1",
    drillhole: "DH-1",
    rows: Array.from({ length: count }, (_, index) => ({
      id: index + 1,
      lithoFrom: index * 10,
      lithoTo: index * 10 + 10,
      lithoCode: "SS",
      lithologyComments: "",
    })),
  };
}

function Harness({ count }: { count: number }) {
  const [document, setDocument] = useState(() => makeDocument(count));
  const rows = document.rows;
  const visibleRows = rows.map((_, index) => index);

  return (
    <UploadDataTable
      rows={rows}
      visibleRows={visibleRows}
      // A fresh validation every render, like the page's deferred pass.
      validation={validateUploadDocument(document, LOOKUPS)}
      lookups={LOOKUPS}
      isReadOnly={false}
      onEdit={(edits: CellEdit[]) =>
        setDocument((current) => applyCellEdits(current, edits) as typeof current)
      }
    />
  );
}

const rendersOf = (rowIndex: number) => renders.get(rowIndex) ?? 0;

describe("Upload Data grid redraws", () => {
  it("redraws only the edited record when one cell changes", () => {
    render(<Harness count={20} />);
    const before = new Map(renders);
    expect(before.size).toBeGreaterThan(5);

    fireEvent.change(screen.getByLabelText("Lithology Comments, record 3"), {
      target: { value: "sandy" },
    });

    expect(screen.getByLabelText("Lithology Comments, record 3")).toHaveValue("sandy");
    expect(rendersOf(2)).toBeGreaterThan(before.get(2) ?? 0);
    for (const [rowIndex, count] of before) {
      if (rowIndex !== 2) expect(rendersOf(rowIndex), `record ${rowIndex + 1}`).toBe(count);
    }
  });

  it("redraws a record whose problems change, and only that one", () => {
    render(<Harness count={20} />);
    const before = new Map(renders);

    // Litho To below Litho From: record 5 becomes invalid.
    fireEvent.change(screen.getByLabelText("Litho To (m), record 5"), {
      target: { value: "1" },
    });

    expect(screen.getByLabelText("Litho To (m), record 5")).toHaveAttribute("aria-invalid", "true");
    for (const [rowIndex, count] of before) {
      if (rowIndex !== 4) expect(rendersOf(rowIndex), `record ${rowIndex + 1}`).toBe(count);
    }
  });
});
