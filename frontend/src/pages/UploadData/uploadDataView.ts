import type { RowStatus, UploadValidation } from "./uploadDataValidation";
import { cellText } from "./uploadDataDocument";
import { tableColumns } from "../RawLitho/constants";
import { formatCount } from "../../utils/format";

/* Pure helpers for what the Upload Data page shows. */

export function recordsWithErrors(count: number) {
  return count === 1 ? "1 record has errors" : `${formatCount(count)} records have errors`;
}

export type StatusFilter = "all" | RowStatus;

export interface FileInfo {
  name: string;
  size: number;
}

// The server's upload limit (UploadDataController DefaultMaxFileSizeBytes).
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function displayValue(value: unknown, empty = "—") {
  return typeof value === "string" && value.trim() ? value.trim() : empty;
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/*
 * Record indices to show, in file order. Rows edited since the filter last
 * changed (`pinned`) stay listed, so fixing an invalid record while showing
 * "Invalid" does not make it vanish under the caret.
 */
export function filterRows(
  rows: readonly unknown[],
  validation: UploadValidation | null,
  search: string,
  status: StatusFilter,
  pinned: ReadonlySet<number>,
) {
  const visible: number[] = [];

  rows.forEach((row, index) => {
    if (
      pinned.has(index) ||
      ((status === "all" || validation?.rowStatus[index] === status) &&
        (!search ||
          tableColumns.some((column) =>
            cellText(row, column.key).toLocaleLowerCase().includes(search),
          )))
    ) {
      visible.push(index);
    }
  });

  return visible;
}

export function describeValidation(validation: UploadValidation | null) {
  if (!validation) return "—";
  if (validation.hasBlockingErrors) {
    return validation.counts.error > 0
      ? recordsWithErrors(validation.counts.error)
      : "Has errors (see Validation summary)";
  }
  const hasWarnings =
    validation.counts.warning > 0 || validation.documentIssues.length > 0;
  return hasWarnings ? "Valid with warnings" : "Valid";
}
