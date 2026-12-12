import { useRef } from "react";
import { act, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { RawLithoRow } from "../src/types/domain";
import { createSchemaRow } from "../src/types/rawLithoSchema";
import { useRawLithoRowFocus } from "../src/pages/RawLitho/hooks/useRawLithoRowFocus";

/*
 * A focus request for a new row can meet a render that does not have the row
 * yet. React runs the passive effects of an earlier, non-urgent commit before
 * it renders the next update, so when a key arrives before they have run, the
 * hook's after-every-render effect runs once more with that commit's rows,
 * after requestFocus and before the new row is rendered. That run used to
 * drop the request (the row was not in `rows`), and the caret stayed in the
 * cell the user pressed Tab in. Seen in keyboard.test.tsx under load.
 */
type Api = ReturnType<typeof useRawLithoRowFocus>;

function Table({ rows, apiRef }: { rows: RawLithoRow[]; apiRef: { current: Api | null } }) {
  const tableBodyRef = useRef<HTMLTableSectionElement>(null);
  apiRef.current = useRawLithoRowFocus({ tableBodyRef, rows, scrollToRowIndex: vi.fn() });
  return (
    <table>
      <tbody ref={tableBodyRef}>
        {rows.map((row) => (
          <tr key={row.id} data-row-id={row.id}>
            <td data-column="lithoTo">
              <input aria-label={`Litho To ${row.id}`} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

describe("focus on a new Raw Litho row", () => {
  it("survives a render that does not have the row yet", () => {
    const first = createSchemaRow("first");
    const added = createSchemaRow("added");
    const apiRef: { current: Api | null } = { current: null };
    const view = render(<Table rows={[first]} apiRef={apiRef} />);
    view.getByLabelText("Litho To first").focus();

    act(() => {
      apiRef.current?.requestFocus(added.id, "lithoTo");
      // The render the earlier commit's effects belong to: no new row yet.
      view.rerender(<Table rows={[first]} apiRef={apiRef} />);
    });
    expect(apiRef.current?.getPendingRowId()).toBe("added");

    view.rerender(<Table rows={[first, added]} apiRef={apiRef} />);
    expect(view.getByLabelText("Litho To added")).toHaveFocus();
    expect(apiRef.current?.getPendingRowId()).toBeNull();
  });

  it("gives up on a row that never arrives instead of waiting forever", () => {
    const first = createSchemaRow("first");
    const apiRef: { current: Api | null } = { current: null };
    const view = render(<Table rows={[first]} apiRef={apiRef} />);

    act(() => apiRef.current?.requestFocus("gone", "lithoTo"));
    for (let render = 0; render < 10; render += 1) {
      view.rerender(<Table rows={[first]} apiRef={apiRef} />);
    }
    expect(apiRef.current?.getPendingRowId()).toBeNull();
  });
});
