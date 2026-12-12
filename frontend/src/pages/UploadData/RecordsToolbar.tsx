import { FIELD, FIELD_CONTROL, FIELD_LABEL } from "../../components/fieldStyles";
import { HELPER_TEXT } from "../../components/uiStyles";
import { formatCount } from "../../utils/format";
import type { StatusFilter } from "./uploadDataView";

const CONTROL = `${FIELD_CONTROL} px-2.5`;

interface RecordsToolbarProps {
  searchInput: string;
  onSearchChange: (text: string) => void;
  statusFilter: StatusFilter;
  onStatusFilterChange: (filter: StatusFilter) => void;
  visibleCount: number;
  totalCount: number;
  isEdited: boolean;
}

/* Search, the status filter and the record count above the Records table. */
function RecordsToolbar({
  searchInput,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  visibleCount,
  totalCount,
  isEdited,
}: RecordsToolbarProps) {
  return (
    <div className="mb-2 flex flex-wrap items-end gap-2.5">
      <label className={FIELD}>
        <span className={FIELD_LABEL}>Search</span>
        <input
          className={`${CONTROL} w-[220px] max-w-full`}
          type="search"
          value={searchInput}
          placeholder="Search records"
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </label>
      <label className={FIELD}>
        <span className={FIELD_LABEL}>Show</span>
        <select
          className={CONTROL}
          value={statusFilter}
          onChange={(event) => onStatusFilterChange(event.target.value as StatusFilter)}
        >
          <option value="all">All records</option>
          <option value="error">Invalid records</option>
          <option value="warning">Records with warnings</option>
          <option value="valid">Valid records</option>
        </select>
      </label>
      <p className={`${HELPER_TEXT} ml-auto`} aria-live="polite">
        Showing {formatCount(visibleCount)} of {formatCount(totalCount)} records
        {isEdited && (
          <span className="ml-2 rounded-ui bg-rl-navy-soft px-1.5 py-0.5 text-[0.75rem] font-semibold text-rl-navy">
            Edited
          </span>
        )}
      </p>
    </div>
  );
}

export default RecordsToolbar;
