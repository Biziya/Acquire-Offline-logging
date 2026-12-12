import type { RefObject } from "react";
import type { AddRowResult, RawLithoRow, RowId } from "../../../types/domain";
import {
  getColumnKeyFromElement,
  getEditableElements,
  getHorizontalStep,
  getRowIdFromElement,
  handleCellNavigation,
  isKeyAlreadyHandled,
  isLastRowArrowDown,
  markKeyAsHandled,
} from "../../../components/dataTable/tableNavigation";
import { tableColumns } from "../constants";
import { rawLithoConfig } from "../config";

const FIRST_COLUMN_KEY = tableColumns[0]?.key ?? null;
const LAST_COLUMN_KEY = tableColumns[tableColumns.length - 1]?.key ?? null;
const { rowHeight } = rawLithoConfig;

interface TableKeyboardOptions {
  rows: readonly RawLithoRow[];
  rowIndexById: ReadonlyMap<string, number>;
  tableBodyRef: RefObject<HTMLTableSectionElement | null>;
  tableWrapperRef: RefObject<HTMLDivElement | null>;
  isEnabled: boolean;
  isBlocked: boolean;
  clearSelection: () => void;
  focusRowCell: (rowId: RowId, columnKey: string | null) => unknown;
  getPendingRowId: () => string | null;
  requestAddRow: () => AddRowResult;
}

/*
 * The Raw Litho table's own keys, for what a cell cannot do alone: moving
 * past the rendered rows (Tab, arrows, PageUp / PageDown), holding Shift + Tab
 * at the first cell, and adding a row from the last one. Cell-to-cell moves
 * inside the rendered rows are handleCellNavigation's (tableNavigation.ts).
 */
export function useRawLithoTableKeyboard({
  rows,
  rowIndexById,
  tableBodyRef,
  tableWrapperRef,
  isEnabled,
  isBlocked,
  clearSelection,
  focusRowCell,
  getPendingRowId,
  requestAddRow,
}: TableKeyboardOptions) {
  /*
   * PageUp / PageDown: the caret moves one screen of rows in the same column,
   * scrolling with it. Without a focused cell the table just scrolls.
   */
  function moveOneScreen(direction: -1 | 1) {
    const frame = tableWrapperRef.current;
    const screenRows = Math.max(1, Math.floor((frame?.clientHeight ?? 0) / rowHeight) - 1);
    const focused = document.activeElement;
    const rowId = tableBodyRef.current?.contains(focused)
      ? (getPendingRowId() ?? getRowIdFromElement(focused))
      : null;
    const index = rowId === null ? undefined : rowIndexById.get(rowId);

    if (index === undefined) {
      if (frame) frame.scrollTop += direction * screenRows * rowHeight;
      return;
    }

    const target = rows[Math.min(Math.max(index + direction * screenRows, 0), rows.length - 1)];
    if (target && String(target.id) !== rowId) {
      focusRowCell(target.id, getColumnKeyFromElement(focused) ?? FIRST_COLUMN_KEY);
    }
  }

  /*
   * Tab / Shift + Tab / ArrowRight / ArrowLeft at the edge of the rendered
   * rows: the cell handler found no neighbour, so continue in the adjacent
   * row, scrolling it into the rendered window. Shift + Tab stops at the first
   * editable cell; forward Tab at the final cell reaches the shared
   * row-creation path.
   */
  function focusAdjacentRow(element: EventTarget, step: number) {
    const rowId = getRowIdFromElement(element);
    const sourceCell = element instanceof Element ? element.closest("td") : null;
    const index = rowId === null ? -1 : (rowIndexById.get(rowId) ?? -1);
    if (index === -1) return false;

    // Looked up once, not once per row tried.
    const renderedRows = new Map(
      Array.from(tableBodyRef.current?.rows ?? [], (row) => [row.dataset.rowId, row]),
    );
    for (let distance = 1; distance <= rows.length; distance += 1) {
      const position = index + step * distance;
      if (position < 0 || position >= rows.length) return false;
      const target = rows[position];
      if (!target) return false;
      const rendered = renderedRows.get(String(target.id));
      if (rendered) {
        const editables = getEditableElements(rendered);
        const input = step > 0 ? editables[0] : editables.at(-1);
        if (!input || input.closest("td") === sourceCell) continue;
        focusRowCell(target.id, getColumnKeyFromElement(input));
      } else {
        focusRowCell(target.id, step > 0 ? FIRST_COLUMN_KEY : LAST_COLUMN_KEY);
      }
      return true;
    }
    return false;
  }

  function handleTableKeyDown(
    event: React.KeyboardEvent<HTMLTableSectionElement>,
  ) {
    if (event.key === "Escape") clearSelection();

    if (!isEnabled || isBlocked) return;

    // A cell handler (arrow navigation, lookup dropdown) already used this key.
    if (isKeyAlreadyHandled(event)) return;
    // Secondary controls and wrappers may not have their own cell handler.
    // Resolve them from the same logical cell before considering the edges.
    if (handleCellNavigation(event)) return;

    const step = getHorizontalStep(event);

    const tbody = tableBodyRef.current;
    const sourceCell = event.target instanceof Element ? event.target.closest("td") : null;
    // The source row's editable cells only: whether the source cell is one,
    // and (on the document's last row) whether it is the final one.
    const sourceRow = sourceCell?.parentElement;
    const editors = step !== 0 && sourceRow ? getEditableElements(sourceRow) : [];
    const isEditableCell = Boolean(sourceCell && editors.some(editor => editor.closest("td") === sourceCell));
    if (step !== 0 && isEditableCell &&
        focusAdjacentRow(event.target, step)) {
      event.preventDefault();
      markKeyAsHandled(event);
      return;
    }

    if (event.key === "Tab" && step < 0 && isEditableCell) {
      // No previous editable cell exists. Prevent native browser navigation
      // without changing focus or wrapping to the table's end. Esc still exits.
      event.preventDefault();
      markKeyAsHandled(event);
      return;
    }

    const focusedRowId = getRowIdFromElement(event.target);
    const focusedIndex = focusedRowId === null ? -1 : (rowIndexById.get(focusedRowId) ?? -1);

    // ArrowUp / ArrowDown past the rendered rows: the neighbour is scrolled
    // into view and focused in the same column. A row still being scrolled
    // to counts as the current one, so a held arrow key loses no presses.
    const pendingRowId = getPendingRowId();
    const rowIndex = pendingRowId === null ? focusedIndex : (rowIndexById.get(pendingRowId) ?? focusedIndex);
    const isVertical = (event.key === "ArrowDown" || event.key === "ArrowUp") &&
      !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
    const neighbour = isVertical && sourceCell && rowIndex !== -1
      ? rows[rowIndex + (event.key === "ArrowDown" ? 1 : -1)]
      : undefined;
    if (neighbour) {
      event.preventDefault();
      markKeyAsHandled(event);
      focusRowCell(neighbour.id, getColumnKeyFromElement(event.target));
      return;
    }

    // Only the document's final row creates a new row.
    if (focusedIndex === -1 || focusedIndex !== rows.length - 1) return;
    const isFinalCellTab = event.key === "Tab" && step === 1 && isEditableCell &&
      editors.at(-1)?.closest("td") === sourceCell;
    if (!isFinalCellTab && !isLastRowArrowDown(event, tbody)) return;

    event.preventDefault();
    markKeyAsHandled(event);
    requestAddRow();
  }

  return { handleTableKeyDown, moveOneScreen };
}
