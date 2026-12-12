import { HEADER_CELL, REQUIRED_MARK } from "../dataTableStyles";

interface ColumnHeaderCellsProps {
  columns: readonly { key: string; label: string }[];
  /* One width per column, in the same order. */
  widths: readonly (string | number | undefined)[];
  /* Columns marked with a red * ("Required field"). */
  requiredKeys?: ReadonlySet<string>;
}

/* The data-column headers, shared by the Raw Litho, Upload Data and Database Viewer tables. */
function ColumnHeaderCells({ columns, widths, requiredKeys }: ColumnHeaderCellsProps) {
  return columns.map((column, index) => (
    <th key={column.key} className={HEADER_CELL} style={{ width: widths[index] }}>
      {column.label}
      {requiredKeys?.has(column.key) && (
        <abbr className={REQUIRED_MARK} title="Required field">
          *
        </abbr>
      )}
    </th>
  ));
}

export default ColumnHeaderCells;
