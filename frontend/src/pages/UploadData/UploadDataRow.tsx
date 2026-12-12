import type { RowField } from "../../types/domain";
import { memo } from "react";
import { isRecord } from "../../types/validation";
import { DEPTH_FIELDS } from "../../types/rawLithoSchema";
import LookupAutocomplete from "../../components/dataTable/LookupAutocomplete";
import RowHeaderCell from "../../components/dataTable/RowHeaderCell";
import { RAW_LITHO_LOOKUP_BY_FIELD } from "../../services/rawLithoLookupConfig";
import { removeWhitespace } from "../../utils/format";
import {
  COMMENT_FIELD_KEYS,
  COMPACT_COLUMN_KEYS,
  tableColumns as columns,
} from "../RawLitho/constants";
import { rawLithoConfig } from "../RawLitho/config";
import { cellText, isEditableValue } from "./uploadDataDocument";
import type { RowStatus, UploadIssue, UploadLookups } from "./uploadDataValidation";
import {
  BODY_CELL,
  CELL_INPUT,
  CELL_NORMAL,
  CELL_SELECTED,
  bodyRowClass,
} from "../../components/dataTableStyles";

export interface DepthDraft {
  rowIndex: number;
  field: RowField;
  text: string;
}

interface UploadDataRowProps {
  /* Position in the listed records (after search and filter), from 0. */
  position: number;
  /* Index of the record in the file. */
  rowIndex: number;
  row: unknown;
  issues: readonly UploadIssue[] | undefined;
  status: RowStatus | undefined;
  selectedColumns: ReadonlySet<RowField> | undefined;
  isRowSelected: boolean;
  isReadOnly: boolean;
  lookups: UploadLookups;
  /* The typed depth text, only when it belongs to this record. */
  depthDraft: DepthDraft | null;
  /* Stable across renders, so an edit elsewhere does not redraw this record. */
  onCellChange: (rowIndex: number, field: RowField, text: string) => void;
  onDepthBlur: () => void;
}

const { rowHeight } = rawLithoConfig;
const RECORD = "record";

// Strongest first: the selection shows over error / warning.
const CELL_STATES = {
  selected: `upload-cell--selected ${CELL_SELECTED}`,
  error:
    "upload-cell--error bg-rl-danger-soft shadow-[inset_0_0_0_2px_var(--color-rl-required-soft)] focus-within:shadow-[inset_0_0_0_2px_var(--color-rl-cell-ring)]",
  warning:
    "upload-cell--warning bg-rl-warning-soft shadow-[inset_0_0_0_2px_var(--color-rl-warning-border)] focus-within:shadow-[inset_0_0_0_2px_var(--color-rl-cell-ring)]",
  normal: CELL_NORMAL,
};

const STATUS_MARKS: Record<RowStatus, { icon: string; className: string; text: string }> = {
  valid: { icon: "M5 12.5l4.5 4.5L19 7.5", className: "text-rl-success", text: "Valid" },
  warning: { icon: "M12 7v6M12 17h.01", className: "text-rl-warning", text: "Warning" },
  error: { icon: "m7 7 10 10M17 7 7 17", className: "text-rl-danger", text: "Invalid" },
};

/*
 * A depth that is a JSON number is stored as a number on every keystroke, so
 * "5." would show as "5" and lose its dot. While the cell has focus it shows
 * the typed text instead, as long as that text still means the stored value
 * (an undo or paste meanwhile shows the new value). Leaving the cell drops
 * the typed text and shows the stored value.
 */
function shownDepthText(draft: DepthDraft | null, field: RowField, value: string) {
  if (!draft || draft.field !== field) return value;
  if (draft.text === value) return value;
  const typed = draft.text.trim();
  return typed !== "" && value.trim() !== "" && Number(typed) === Number(value)
    ? draft.text
    : value;
}

/* One record of the Upload Data grid: number, status and the data cells. */
function UploadDataRow({
  position,
  rowIndex,
  row,
  issues,
  status,
  selectedColumns,
  isRowSelected,
  isReadOnly,
  lookups,
  depthDraft,
  onCellChange,
  onDepthBlur,
}: UploadDataRowProps) {
  const rowId = String(rowIndex);
  const mark = status ? STATUS_MARKS[status] : null;
  const messages = Array.from(new Set(issues?.map((issue) => issue.message)));

  return (
    <tr
      className={bodyRowClass(position)}
      style={{ height: rowHeight }}
      aria-rowindex={position + 2}
      data-row-id={rowId}
    >
      <RowHeaderCell
        number={rowIndex + 1}
        isSelected={isRowSelected}
        isEnabled={!isReadOnly}
        rowNoun={RECORD}
      />
      <td
        className={`${BODY_CELL} font-bold ${mark?.className ?? ""}`}
        title={messages.join("\n") || mark?.text}
      >
        {mark && (
          <>
            <svg className="inline size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={mark.icon} /></svg>
            <span className="sr-only">
              {mark.text}
              {messages.length > 0 ? `: ${messages.join(" ")}` : ""}
            </span>
          </>
        )}
      </td>

      {columns.map((column, columnIndex) => {
        const cellIssues = issues?.filter((issue) => issue.field === column.key);
        const severity = cellIssues?.some((issue) => issue.severity === "error")
          ? "error"
          : cellIssues?.length
            ? "warning"
            : null;
        const isSelected = selectedColumns?.has(column.key) ?? false;
        const state = isSelected
          ? CELL_STATES.selected
          : (severity && CELL_STATES[severity]) || CELL_STATES.normal;
        const isEditable = isRecord(row) && isEditableValue(row[column.key]);
        const lookup = RAW_LITHO_LOOKUP_BY_FIELD[column.key];
        const isCompact = COMPACT_COLUMN_KEYS.has(column.key);
        const value = cellText(row, column.key);
        const isDepth = DEPTH_FIELDS.has(column.key);
        const dataAttributes = {
          "data-cell": `${position}:${columnIndex}`,
          "data-row-index": rowIndex,
          "data-field": column.key,
        } as const;
        const lookupState = lookups.state[column.key];

        return (
          <td
            key={column.key}
            className={`${BODY_CELL} focus-within:relative focus-within:z-[1] ${state}`}
            title={cellIssues?.map((issue) => issue.message).join("\n")}
            data-column={column.key}
          >
            {lookup && isEditable ? (
              <LookupAutocomplete
                rowIndex={rowIndex}
                lookup={lookup}
                records={lookup.options ?? lookups.records[column.key] ?? []}
                value={value}
                onValueChange={(text) => onCellChange(rowIndex, column.key, text)}
                isEnabled={!isReadOnly}
                isLoading={!lookup.options && lookupState === "loading"}
                error={
                  !lookup.options && lookupState === "unavailable"
                    ? `${lookup.label} unavailable`
                    : ""
                }
                isCompact={isCompact}
                inputData={dataAttributes}
                allowUnlistedCodes
              />
            ) : (
              <input
                {...dataAttributes}
                className={`${CELL_INPUT} ${isCompact ? "px-0.5" : "px-1"}`}
                type="text"
                inputMode={isDepth ? "decimal" : undefined}
                value={isDepth ? shownDepthText(depthDraft, column.key, value) : value}
                readOnly={isReadOnly || !isEditable}
                autoComplete="off"
                aria-label={`${column.label}, record ${rowIndex + 1}`}
                aria-invalid={severity === "error" || undefined}
                onChange={(event) => {
                  // Only free-text comments may hold spaces.
                  const text = COMMENT_FIELD_KEYS.has(column.key)
                    ? event.target.value
                    : removeWhitespace(event.target.value);
                  onCellChange(rowIndex, column.key, text);
                }}
                onBlur={isDepth ? onDepthBlur : undefined}
              />
            )}
          </td>
        );
      })}
    </tr>
  );
}

/*
 * Validation builds new issue arrays on every run, so issues are compared by
 * content; everything else by identity.
 */
function sameIssues(
  previous: readonly UploadIssue[] | undefined,
  next: readonly UploadIssue[] | undefined,
) {
  if (previous === next) return true;
  if (!previous || !next || previous.length !== next.length) return false;
  return previous.every((issue, index) => {
    const other = next[index];
    return (
      other !== undefined &&
      issue.message === other.message &&
      issue.severity === other.severity &&
      issue.field === other.field
    );
  });
}

export default memo(UploadDataRow, (previous, next) =>
  (Object.keys(next) as (keyof UploadDataRowProps)[]).every((key) =>
    key === "issues"
      ? sameIssues(previous.issues, next.issues)
      : Object.is(previous[key], next[key]),
  ),
);
