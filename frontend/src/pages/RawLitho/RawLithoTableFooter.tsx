import { SECONDARY_BUTTON } from "../../components/uiStyles";
import { countLabel } from "../../components/dataTable/tableSelection";

// The keyboard shortcut shown inside a button, for sighted users only (the
// button's title names it for everyone).
function KeyHint({ children }: { children: string }) {
  return (
    <kbd aria-hidden="true" className="ml-1.5 rounded-sm border border-current/25 px-1 font-sans text-[0.75rem] font-normal opacity-70">
      {children}
    </kbd>
  );
}

interface RawLithoTableFooterProps {
  rowCount: number;
  isEnabled: boolean;
  onAddRow: () => unknown;
  /* The page's own controls at the right end (Save JSON). */
  footerEnd?: React.ReactNode;
}

/*
 * One bar under the table: Add row on the left, the row count centred, and
 * the page's own controls (Save JSON) on the right. Deleting lives in the
 * selection bar above the table. On narrow screens the count takes its own
 * centred line below the buttons.
 */
function RawLithoTableFooter({ rowCount, isEnabled, onAddRow, footerEnd }: RawLithoTableFooterProps) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-2 lg:grid lg:grid-cols-[1fr_auto_1fr]">
      <div className="flex gap-4">
        {/*
          Stays clickable while the page is enabled: adding is what reports
          the missing fields or the overlapping interval, so disabling the
          button would hide the reason the row was rejected.
        */}
        <button
          className={SECONDARY_BUTTON}
          type="button"
          onClick={() => onAddRow()}
          disabled={!isEnabled}
          title="Add row (F4)"
        >
          Add row<KeyHint>F4</KeyHint>
        </button>
      </div>

      <p
        className="m-0 text-center text-[0.8125rem] font-semibold text-rl-text tabular-nums max-lg:order-last max-lg:w-full lg:justify-self-center"
        aria-live="polite"
      >
        {countLabel(rowCount, "row")}
      </p>

      {footerEnd && (
        <div className="ml-auto flex items-center gap-2 lg:justify-self-end">
          {footerEnd}
        </div>
      )}
    </div>
  );
}

export default RawLithoTableFooter;
