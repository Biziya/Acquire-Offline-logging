import type {
  RawLithoRow as RawLithoRowRecord,
  RowField,
  LookupData,
  LookupStatuses,
  RowChange,
  AddRowResult,
  Notify,
} from "../../types/domain";
import { useCallback, useDeferredValue, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import RawLithoRow from "./RawLithoRow";
import RawLithoDraftStatusBanner from "./RawLithoDraftStatusBanner";
import RawLithoTableFooter from "./RawLithoTableFooter";
import { useRawLithoShortcuts } from "./hooks/useRawLithoShortcuts";
import { useRawLithoRowFocus } from "./hooks/useRawLithoRowFocus";
import { useRawLithoTableKeyboard } from "./hooks/useRawLithoTableKeyboard";
import { focusCellInRow, markKeyAsHandled } from "../../components/dataTable/tableNavigation";
import {
  buildClipboardText,
  getCellRef,
  getRowCells,
  planPaste,
  type CellEdit,
  type CellRef,
} from "./rawLithoClipboard";
import { isTabularClipboard, parseClipboardText } from "../../components/dataTable/clipboardText";
import { findOverlappingIntervalRowIds } from "./rawLithoValidation";
import ConfirmDialog from "../../components/ConfirmDialog";
import SelectionBar from "../../components/dataTable/SelectionBar";
import { countLabel, formatRowNumbers } from "../../components/dataTable/tableSelection";
import { SelectAllHeaderCell } from "../../components/dataTable/RowHeaderCell";
import { useTableSelection } from "../../components/dataTable/useTableSelection";
import type { RowId } from "../../types/domain";
import {
  INDEX_COLUMN_WIDTH,
  REQUIRED_COLUMN_KEYS,
  TOAST_NOTIFICATIONS,
  tableColumns,
} from "./constants";
import ColumnHeaderCells from "../../components/dataTable/ColumnHeaderCells";
import SpacerRow from "../../components/dataTable/SpacerRow";
import { getVirtualWindow } from "../../components/dataTable/virtualWindow";
import { HEADER_CELL, TABLE, TABLE_FRAME } from "../../components/dataTableStyles";
import { rawLithoConfig } from "./config";

interface RawLithoTableProps {
  rows: RawLithoRowRecord[];
  lookupData: LookupData;
  lookupStatus: LookupStatuses;
  onRowChange: RowChange;
  onDepthCommit: (rowId: RowId) => void;
  onPasteCells: (edits: CellEdit[]) => void;
  showToast: Notify;
  onAddRow: () => AddRowResult;
  /*
   * Deleting selected rows / clearing selected cells. Both are confirmed in a
   * dialog first; they resolve true once the change is saved as a draft.
   * Without them the selection bar offers no Delete / Clear and F5 does
   * nothing.
   */
  onRemoveRows?: (rowIds: RowId[]) => Promise<boolean>;
  onClearCells?: (cells: CellRef[]) => Promise<boolean>;
  /* Offered as Undo in the toast after a delete or clear. */
  onUndo?: () => unknown;
  isEnabled: boolean;
  isBlocked?: boolean;
  /* Rendered at the right end of the bar under the table (Save). */
  footerEnd?: React.ReactNode;
}

const FALLBACK_FOCUS_FIELD = "lithoTo";
const NEW_ROW_FOCUS_FIELD = "lithoTo";

const COLUMN_KEYS: readonly RowField[] = tableColumns.map((column) => column.key);
const COLUMN_WIDTHS = tableColumns.map((column) => column.width);
const { rowHeight, minWidth, overscan } = rawLithoConfig;

/* "20 – 35 m": smallest to largest depth of the rows, for the delete dialog. */
function describeDepthSpan(rows: readonly RawLithoRowRecord[]) {
  const depths = rows
    .flatMap((row) => [row.lithoFrom, row.lithoTo])
    .filter((value) => String(value ?? "").trim() !== "")
    .map(Number)
    .filter(Number.isFinite);
  if (depths.length === 0) return "";

  return `${Math.min(...depths)} – ${Math.max(...depths)} m`;
}

function RawLithoTable({
  rows,
  lookupData,
  lookupStatus,
  onRowChange,
  onDepthCommit,
  onPasteCells,
  showToast,
  onAddRow,
  onRemoveRows,
  onClearCells,
  onUndo,
  isEnabled,
  isBlocked: isBlockedOutside = false,
  footerEnd,
}: RawLithoTableProps) {
  const tableWrapperRef = useRef<HTMLDivElement>(null);
  const tableBodyRef = useRef<HTMLTableSectionElement>(null);
  const tabNavigationActive = useRef(true);
  const [pendingDelete, setPendingDelete] = useState<
    | { kind: "rows"; rowIds: RowId[] }
    | { kind: "cells"; cells: CellRef[] }
    | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const isBlocked = isBlockedOutside || pendingDelete !== null;

  const rowIds = useMemo(() => rows.map((row) => String(row.id)), [rows]);
  const rowIndexById = useMemo(
    () => new Map(rowIds.map((rowId, index) => [rowId, index])),
    [rowIds],
  );

  /*
   * Every row lives in one scrolling table, but only the rows in view (plus
   * `overscan`) are in the DOM: two spacer rows stand in for the rest, which
   * keeps real <table> layout and the sticky header. Rows have a fixed height.
   */
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => tableWrapperRef.current,
    estimateSize: () => rowHeight,
    overscan,
    getItemKey: (index) => rowIds[index] ?? index,
    initialRect: { width: minWidth, height: rowHeight * 20 },
  });
  const scrollToRowIndex = useCallback(
    (index: number) => virtualizer.scrollToIndex(index, { align: "auto" }),
    [virtualizer],
  );

  const focusRenderedCell = useCallback(
    (rowId: string, columnKey: RowField) =>
      focusCellInRow(tableBodyRef.current, rowId, columnKey),
    [],
  );

  // The one selection: cells by row id and column key, so it survives
  // sorting and scrolling. A row counts as selected when every one of its
  // cells is (useTableSelection: drag, Shift, Ctrl, row numbers).
  const {
    selectedCells,
    setSelectedCells,
    selectedColumnsByRow,
    fullRowIds,
    fullRowIdSet,
    selectedRowCount,
    isWholeRowSelection,
    selectAll,
    clearSelection,
    noteFocus,
  } = useTableSelection({
    rowIds,
    columnKeys: COLUMN_KEYS,
    frameRef: tableWrapperRef,
    bodyRef: tableBodyRef,
    isBlocked,
    focusRenderedCell,
  });

  function rowNumbersOf(ids: readonly (string | RowId)[]) {
    return ids.flatMap((rowId) => {
      const index = rowIndexById.get(String(rowId));
      return index === undefined ? [] : [index + 1];
    });
  }

  function requestDeleteRows(rowIds: RowId[] = fullRowIds) {
    if (!onRemoveRows || !isEnabled || isBlocked || rowIds.length === 0) return false;
    setPendingDelete({ kind: "rows", rowIds });
    return true;
  }

  function requestClearCells() {
    if (!onClearCells || !isEnabled || isBlocked || selectedCells.length === 0) return false;
    setPendingDelete({ kind: "cells", cells: selectedCells });
    return true;
  }

  /*
   * Delete key: whole selected rows ask to be deleted, several selected cells
   * ask to be cleared. One cell (or none) is left to the cell's own clear.
   */
  function requestBulkDelete() {
    if (isWholeRowSelection) return requestDeleteRows();
    if (selectedCells.length > 1) return requestClearCells();
    return false;
  }

  /* F5: select the last row and ask to delete it, like any selected row. */
  function requestDeleteLastRow() {
    const lastRow = rows.at(-1);
    if (!lastRow || !onRemoveRows) return;
    setSelectedCells(getRowCells(String(lastRow.id)));
    requestDeleteRows([lastRow.id]);
  }

  async function confirmDelete() {
    if (!pendingDelete || isDeleting) return;
    setIsDeleting(true);

    let succeeded: boolean;
    try {
      succeeded =
        pendingDelete.kind === "rows"
          ? ((await onRemoveRows?.(pendingDelete.rowIds)) ?? false)
          : ((await onClearCells?.(pendingDelete.cells)) ?? false);
    } catch {
      succeeded = false;
    }

    setIsDeleting(false);
    setPendingDelete(null);
    if (!succeeded) {
      showToast(TOAST_NOTIFICATIONS.deleteFailed);
      return;
    }

    setSelectedCells([]);
    const isRows = pendingDelete.kind === "rows";
    const count = isRows ? pendingDelete.rowIds.length : pendingDelete.cells.length;
    showToast({
      ...(isRows ? TOAST_NOTIFICATIONS.rowsRemoved : TOAST_NOTIFICATIONS.cellsCleared),
      message: `${countLabel(count, isRows ? "row" : "cell")} ${isRows ? "deleted" : "cleared"}`,
      ...(onUndo ? { action: { label: "Undo", onClick: () => void onUndo() } } : {}),
    });
  }

  function cancelDelete() {
    if (!isDeleting) setPendingDelete(null);
  }

  // Deferred: typing never waits on the overlap check of a long drillhole.
  const deferredRows = useDeferredValue(rows);
  const overlappingRowIds = useMemo(
    () => findOverlappingIntervalRowIds(deferredRows),
    [deferredRows],
  );
  const canDeleteLastRow = isEnabled && rows.length > 0 && Boolean(onRemoveRows);

  const { focusRowCell, requestFocus, handleTableFocus, getPendingRowId } = useRawLithoRowFocus({
    tableBodyRef,
    rows,
    scrollToRowIndex,
  });

  /*
   * Every route into row creation goes through here: the Add Row button, F4,
   * Tab from the final editable cell and ArrowDown from the last row. `onAddRow` owns the
   * validation; this function owns only where the caret ends up.
   *
   * Both branches address the row by id, because the new row is sorted into
   * position by Litho From and is not necessarily the last row.
   */
  const requestAddRow = useCallback(() => {
    const result = onAddRow();

    // A new row copies Litho From from the previous Litho To, so the caret
    // starts in Litho To, the first cell left to fill.
    if (result?.created) {
      requestFocus(result.rowId, NEW_ROW_FOCUS_FIELD);
      return result;
    }

    // Focus locks onto the invalid cell, scrolling to it if it is out of view.
    if (result?.rowId === undefined) return result;

    focusRowCell(result.rowId, result.focusField ?? FALLBACK_FOCUS_FIELD);
    return result;
  }, [focusRowCell, onAddRow, requestFocus]);

  const { handleTableKeyDown, moveOneScreen } = useRawLithoTableKeyboard({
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
  });

  useRawLithoShortcuts({
    isEnabled,
    isBlocked,
    canRemoveLastRow: canDeleteLastRow,
    onAddRow: requestAddRow,
    onRemoveLastRow: requestDeleteLastRow,
    onScreenMove: moveOneScreen,
  });

  /* With cells selected, Ctrl + C copies them; otherwise the input's own text. */
  function handleCopy(event: React.ClipboardEvent<HTMLTableSectionElement>) {
    if (selectedCells.length === 0) return;

    event.preventDefault();

    try {
      event.clipboardData.setData(
        "text/plain",
        buildClipboardText(rows, selectedCells),
      );
      showToast(TOAST_NOTIFICATIONS.cellsCopied);
    } catch {
      showToast(TOAST_NOTIFICATIONS.clipboardUnavailable);
    }
  }

  /*
   * Ctrl + V into the selection, or into the focused cell when the clipboard
   * holds several cells (copied from Excel). A single value pasted without a
   * selection is left to the input, so ordinary text paste is unchanged.
   */
  function handlePaste(event: React.ClipboardEvent<HTMLTableSectionElement>) {
    if (!isEnabled || isBlocked) return;

    let text: string;

    try {
      text = event.clipboardData.getData("text/plain");
    } catch {
      if (selectedCells.length === 0) return;

      event.preventDefault();
      showToast(TOAST_NOTIFICATIONS.clipboardUnavailable);
      return;
    }

    const grid = parseClipboardText(text);
    const focusedCell = getCellRef(event.target);

    if (selectedCells.length === 0 && !isTabularClipboard(grid)) return;

    const targets =
      selectedCells.length > 0
        ? selectedCells
        : focusedCell
          ? [focusedCell]
          : [];
    if (targets.length === 0) return;

    event.preventDefault();
    if (text === "") return;

    const plan = planPaste(rows, targets, grid, lookupData);

    if ("issue" in plan) {
      showToast(TOAST_NOTIFICATIONS[plan.issue]);
      return;
    }

    onPasteCells(plan.edits);
  }

  const deleteDialog = pendingDelete && (() => {
    if (pendingDelete.kind === "rows") {
      const count = pendingDelete.rowIds.length;
      const ids = new Set(pendingDelete.rowIds.map(String));
      const depthSpan = describeDepthSpan(rows.filter((row) => ids.has(String(row.id))));
      const rowsLabel = countLabel(count, "row");
      return (
        <ConfirmDialog
          title={`Delete ${rowsLabel}?`}
          message={
            count === rows.length
              ? "Every row and all its values will be deleted. One empty row is left to start again. You can undo this right after."
              : count === 1
                ? "This row and all its values will be deleted. You can undo this right after."
                : "These rows and all their values will be deleted. You can undo this right after."
          }
          facts={[
            ["Rows", formatRowNumbers(rowNumbersOf(pendingDelete.rowIds))],
            ...(depthSpan ? [["Depth", depthSpan] as [string, string]] : []),
          ]}
          confirmLabel={`Delete ${rowsLabel}`}
          busyLabel="Deleting…"
          isBusy={isDeleting}
          onConfirm={confirmDelete}
          onCancel={cancelDelete}
        />
      );
    }
    const count = pendingDelete.cells.length;
    const rowIds = [...new Set(pendingDelete.cells.map((cell) => cell.rowId))];
    return (
      <ConfirmDialog
        title={`Clear ${countLabel(count, "cell")}?`}
        message="The values in the selected cells will be emptied. The rows stay. You can undo this right after."
        facts={[
          ["Cells", String(count)],
          ["Rows", formatRowNumbers(rowNumbersOf(rowIds))],
        ]}
        confirmLabel="Clear values"
        busyLabel="Clearing…"
        isBusy={isDeleting}
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />
    );
  })();

  const canSelectAll = isEnabled && rows.length > 0;
  const { items, paddingTop, paddingBottom } = getVirtualWindow(virtualizer);
  const columnCount = tableColumns.length + 1;

  return (
    <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col">
      {deleteDialog}
      <RawLithoDraftStatusBanner />
      <SelectionBar
        cellCount={selectedCells.length}
        rowCount={selectedRowCount}
        wholeRowCount={isWholeRowSelection ? fullRowIds.length : 0}
        wholeRowNumbers={isWholeRowSelection ? formatRowNumbers(rowNumbersOf(fullRowIds)) : ""}
        isEnabled={isEnabled && !isBlocked}
        onClearValues={onClearCells ? requestClearCells : undefined}
        onDeleteRows={onRemoveRows ? () => requestDeleteRows() : undefined}
        onDismiss={clearSelection}
      />
      <div ref={tableWrapperRef} className={TABLE_FRAME}>
        <table
          className={TABLE}
          style={{ minWidth }}
          aria-rowcount={rows.length + 1}
        >
          <thead>
            <tr>
              <SelectAllHeaderCell
                className={HEADER_CELL}
                width={INDEX_COLUMN_WIDTH}
                isEnabled={canSelectAll}
                onSelectAll={selectAll}
              />

              <ColumnHeaderCells
                columns={tableColumns}
                widths={COLUMN_WIDTHS}
                requiredKeys={REQUIRED_COLUMN_KEYS}
              />
            </tr>
          </thead>

          <tbody
            ref={tableBodyRef}
            onKeyDownCapture={(event) => {
              // Bulk Delete runs before the cell's own single-cell clear.
              if (event.key === "Delete" && !event.altKey && !event.ctrlKey &&
                  !event.metaKey && !event.shiftKey) {
                if (requestBulkDelete()) {
                  event.preventDefault();
                  event.stopPropagation();
                  markKeyAsHandled(event);
                  return;
                }
              }
              if (event.key === "Escape") tabNavigationActive.current = false;
              if (event.key === "Tab" && !tabNavigationActive.current) {
                // Explicitly leaving editing: skip cell handlers and allow the
                // browser default. This listener exists only on the table body.
                event.stopPropagation();
              }
            }}
            onMouseDownCapture={() => { tabNavigationActive.current = true; }}
            onKeyDown={handleTableKeyDown}
            onFocus={(event) => {
              if (!(event.relatedTarget instanceof Node) ||
                  !event.currentTarget.contains(event.relatedTarget)) {
                tabNavigationActive.current = true;
              }
              noteFocus(event.target);
              handleTableFocus(event);
            }}
            onCopy={handleCopy}
            onPaste={handlePaste}
          >
            <SpacerRow height={paddingTop} colSpan={columnCount} />

            {items.map((item) => {
              const row = rows[item.index];
              if (!row) return null;
              const rowId = String(row.id);
              return (
                <RawLithoRow
                  key={row.id}
                  row={row}
                  rowIndex={item.index}
                  lookupData={lookupData}
                  lookupStatus={lookupStatus}
                  onRowChange={onRowChange}
                  onDepthCommit={onDepthCommit}
                  isEnabled={isEnabled}
                  hasOverlappingInterval={overlappingRowIds.has(row.id)}
                  selectedColumns={selectedColumnsByRow.get(rowId)}
                  isRowSelected={fullRowIdSet.has(rowId)}
                />
              );
            })}

            <SpacerRow height={paddingBottom} colSpan={columnCount} />
          </tbody>
        </table>
      </div>

      <RawLithoTableFooter
        rowCount={rows.length}
        isEnabled={isEnabled}
        onAddRow={requestAddRow}
        footerEnd={footerEnd}
      />
    </div>
  );
}

export default RawLithoTable;
