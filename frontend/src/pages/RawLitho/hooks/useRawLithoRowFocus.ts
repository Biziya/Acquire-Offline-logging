import type { RawLithoRow, RowId } from "../../../types/domain";
import { useCallback, useEffect, useRef } from "react";
import {
  focusCellInRow,
  getColumnKeyFromElement,
  getRowIdFromElement,
  hasLostFocus,
} from "../../../components/dataTable/tableNavigation";

interface FocusRequest {
  rowId: RowId;
  columnKey: string | null;
}




// Renders to wait for a scrolled-to row before giving up on focusing it.
const MAX_FOCUS_ATTEMPTS = 5;

/*
 * Keeps the caret attached to a logical row rather than to a table position.
 *
 * Rows are reordered by Litho From, so a row the user is editing can change
 * index — and can scroll out of the rendered (virtualized) window. Everything
 * here addresses rows by their stable `row.id`.
 *
 * Two focus paths:
 *   requestFocus(rowId, columnKey)  focus after the next render (a new row that
 *                                   does not exist in the DOM yet)
 *   focusRowCell(rowId, columnKey)  focus now, scrolling the row into the
 *                                   rendered window first when it is not in it
 *
 * On top of that, a reorder that drops focus restores it to the cell the user
 * was last in.
 */
export function useRawLithoRowFocus({
  tableBodyRef,
  rows,
  scrollToRowIndex,
}: {
  tableBodyRef: React.RefObject<HTMLTableSectionElement | null>;
  rows: RawLithoRow[];
  /* Brings the row at this index into the rendered window. */
  scrollToRowIndex: (index: number) => void;
}) {
  const pendingFocus = useRef<FocusRequest | null>(null);
  const attempts = useRef(0);
  const lastFocusedCell = useRef<FocusRequest | null>(null);
  const previousRowOrder = useRef<string | null>(null);

  const focusRowCell = useCallback(
    (rowId: RowId, columnKey: string | null = null) => {
      const isRetry =
        pendingFocus.current !== null &&
        String(pendingFocus.current.rowId) === String(rowId);

      // Focus placed: any older request is done with too (the latest wins).
      if (focusCellInRow(tableBodyRef.current, rowId, columnKey)) {
        attempts.current = 0;
        pendingFocus.current = null;
        return true;
      }

      // Not rendered: scroll it into the window and try again after rendering.
      // A requested row that is not in `rows` yet is waited for too: a new
      // row, met by a render older than it (see the effect below). Either
      // way the retries of one target are capped.
      const index = rows.findIndex((row) => String(row.id) === String(rowId));
      if (!isRetry) attempts.current = 0;
      if ((index === -1 && !isRetry) || attempts.current >= MAX_FOCUS_ATTEMPTS) {
        attempts.current = 0;
        pendingFocus.current = null;
        return false;
      }

      attempts.current += 1;
      pendingFocus.current = { rowId, columnKey };
      if (index !== -1) scrollToRowIndex(index);
      return false;
    },
    [rows, scrollToRowIndex, tableBodyRef],
  );

  const requestFocus = useCallback(
    (rowId: RowId, columnKey: string | null = null) => {
      attempts.current = 0;
      pendingFocus.current = { rowId, columnKey };
    },
    [],
  );

  /* Bind to the table body's onFocus to remember where the user is. */
  const handleTableFocus = useCallback(
    (event: React.FocusEvent<HTMLTableSectionElement>) => {
      const rowId = getRowIdFromElement(event.target);
      const columnKey = getColumnKeyFromElement(event.target);

      if (rowId === null || !columnKey) return;

      lastFocusedCell.current = { rowId, columnKey };
    },
    [],
  );

  // After every render: a requested row may have just been rendered (a new
  // row, or one the virtualized table has scrolled to).
  //
  // This can also run for a render older than the request. React runs the
  // effects of an earlier, non-urgent commit before it renders the next
  // update, so when a key arrives before they have run (a slow PC, a key
  // pressed right after an edit), this effect runs after requestFocus with
  // that commit's rows, which do not have the new row yet. The request is
  // therefore left to focusRowCell, which keeps it for the next render,
  // instead of being cleared here; clearing it lost the caret for good.
  useEffect(() => {
    const focusRequest = pendingFocus.current;
    if (!focusRequest) return;

    focusRowCell(focusRequest.rowId, focusRequest.columnKey);
  });

  useEffect(() => {
    const rowOrder = rows.map((row) => row.id).join("|");
    const previousOrder = previousRowOrder.current;

    previousRowOrder.current = rowOrder;

    // Nothing moved, first render, or a more specific request is already queued.
    if (previousOrder === null || previousOrder === rowOrder) return;
    if (pendingFocus.current) return;

    // Focus that moved somewhere deliberate is left alone.
    if (!hasLostFocus()) return;

    const target = lastFocusedCell.current;
    if (!target) return;

    focusRowCell(target.rowId, target.columnKey);
  }, [focusRowCell, rows]);

  /*
   * The row a focus request is still scrolling to, if any. Keys pressed
   * before it renders (a held arrow key) move on from there, not from the
   * row that still has the caret, so no key press is lost.
   */
  const getPendingRowId = useCallback(
    () => (pendingFocus.current ? String(pendingFocus.current.rowId) : null),
    [],
  );

  return { focusRowCell, requestFocus, handleTableFocus, getPendingRowId };
}
