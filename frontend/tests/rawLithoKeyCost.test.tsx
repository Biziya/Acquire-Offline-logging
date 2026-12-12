/*
 * Tab and the arrow keys in the Raw Litho table look only at the rows they
 * move between. They used to check the visibility (getComputedStyle) of every
 * editable cell in the rendered table, twice per key press: about 125 ms per
 * Tab with 59 rows rendered in jsdom, and noticeable in a browser on a long
 * drillhole. Counting style lookups keeps this from coming back.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import RawLithoTable from "../src/pages/RawLitho/RawLithoTable";
import { useRawLithoWorkspace } from "../src/pages/RawLitho/hooks/useRawLithoWorkspace";
import { createSchemaRow } from "../src/types/rawLithoSchema";
import { createRawLithoDocument } from "../src/pages/RawLitho/rawLithoHelpers";
import { writeRawLithoDraft } from "../src/services/IndexDB/rawLithoDraftDb";
import { stubDesktopViewport } from "./viewport";

stubDesktopViewport(1280, 1200);
const toast = vi.fn();

function TableHarness() {
  const workspace = useRawLithoWorkspace({
    drillholes: [{ holeId: "KEYCOST", campaign: "C", projectCode: "P" }],
    showToast: toast,
  });
  return (
    <>
      <button onClick={() => workspace.selectDrillhole("KEYCOST")}>Select</button>
      <RawLithoTable
        rows={workspace.rows}
        lookupData={{
          lithoCode: [{ lithoCode: "Unknown" }],
          colorCode: [{ colourCode: "Unknown" }],
          redoxCode: [{ redoxCode: "Unknown" }],
        }}
        lookupStatus={{}}
        onRowChange={workspace.updateRow}
        onDepthCommit={workspace.commitDepthEdit}
        onPasteCells={workspace.pasteCells}
        showToast={toast}
        onAddRow={workspace.tryAddRow}
        isEnabled={workspace.isPageEnabled}
      />
    </>
  );
}

async function openTable(rowCount: number) {
  const rows = Array.from({ length: rowCount }, (_, index) => ({
    ...createSchemaRow(`r${index}`),
    lithoFrom: String(index * 10),
    lithoTo: String(index * 10 + 10),
    lithoCode: "Unknown",
    colorCode: "Unknown",
    redoxCode: "Unknown",
  }));
  await writeRawLithoDraft("KEYCOST", createRawLithoDocument({ drillhole: "KEYCOST", rows }));
  const user = userEvent.setup();
  render(<TableHarness />);
  await user.click(screen.getByText("Select"));
  await waitFor(() => expect(screen.getByLabelText("Litho From (m), row 1")).toBeEnabled());
  expect(document.querySelectorAll("tr[data-row-id]").length).toBeGreaterThan(40);
}

/* Style lookups made while pressing `key` in the cell labelled `label`. */
function styleLookups(label: string, key: string, shiftKey = false) {
  const cell = screen.getByLabelText(label);
  cell.focus();
  const spy = vi.spyOn(window, "getComputedStyle");
  fireEvent.keyDown(cell, { key, shiftKey });
  const count = spy.mock.calls.length;
  spy.mockRestore();
  return count;
}

afterEach(() => vi.restoreAllMocks());

// One row is about 15 editable cells plus their ancestors; the whole rendered
// table is several hundred.
const ONE_OR_TWO_ROWS = 60;

describe("Raw Litho key press cost", () => {
  it("Tab inside a row checks only that row", async () => {
    await openTable(200);
    expect(styleLookups("Litho From (m), row 5", "Tab")).toBeLessThan(ONE_OR_TWO_ROWS);
    expect(document.activeElement).toBe(screen.getByLabelText("Litho To (m), row 5"));
  });

  it("Tab and Shift + Tab across a row end check only the two rows", async () => {
    await openTable(200);
    expect(styleLookups("Hardness, row 5", "Tab")).toBeLessThan(ONE_OR_TWO_ROWS);
    expect(document.activeElement).toBe(screen.getByLabelText("Litho From (m), row 6"));
    expect(styleLookups("Litho From (m), row 6", "Tab", true)).toBeLessThan(ONE_OR_TWO_ROWS);
    expect(document.activeElement).toBe(screen.getByLabelText("Hardness, row 5"));
  });
});
