import type { CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  DROPDOWN_MUTED,
  DROPDOWN_OPTION_ACTIVE,
  DROPDOWN_OPTION_HOVER,
  TABLE_DROPDOWN_MENU,
  TABLE_DROPDOWN_OPTION,
} from "../dropdownStyles";
import { normalizeLookupCode, type LookupOption } from "./lookupOptions";

const MENU_ITEM = TABLE_DROPDOWN_OPTION;
const MENU_STATUS = `text-[0.8125rem] ${DROPDOWN_MUTED}`;

interface LookupSuggestionListProps {
  id: string;
  style: CSSProperties;
  suggestions: readonly LookupOption[];
  highlightedIndex: number;
  /* The cell's saved value, marked as selected in the list. */
  value: string;
  isLoading: boolean;
  hasOptions: boolean;
  /* Text is typed and nothing matches it. */
  showNoMatches: boolean;
  onSelect: (suggestion: LookupOption) => void;
}

/*
 * The open list under a dropdown cell. It is rendered into <body>, so the
 * table's scroll frame cannot clip it; `style` places it under the cell.
 * Options are chosen on mouse down, before the cell loses focus.
 */
function LookupSuggestionList({
  id,
  style,
  suggestions,
  highlightedIndex,
  value,
  isLoading,
  hasOptions,
  showNoMatches,
  onSelect,
}: LookupSuggestionListProps) {
  return createPortal(
    <ul id={id} className={TABLE_DROPDOWN_MENU} role="listbox" style={style}>
      {isLoading && !hasOptions && (
        <li className={`${MENU_ITEM} ${MENU_STATUS}`} role="status">
          Loading values…
        </li>
      )}

      {suggestions.map((suggestion, index) => (
        <li
          id={`${id}-option-${index}`}
          className={`${MENU_ITEM} cursor-pointer ${
            // The faded "Empty" option keeps its grey text when highlighted.
            suggestion.code === "" ? `hover:bg-rl-navy-soft ${DROPDOWN_MUTED}` : DROPDOWN_OPTION_HOVER
          }${
            index === highlightedIndex
              ? ` raw-litho-lookup-suggestion--active ${suggestion.code === "" ? "bg-rl-navy-soft" : DROPDOWN_OPTION_ACTIVE}`
              : ""
          }`}
          key={suggestion.code}
          role="option"
          aria-selected={normalizeLookupCode(suggestion.code) === normalizeLookupCode(value)}
          onMouseDown={(event) => {
            event.preventDefault();
            onSelect(suggestion);
          }}
        >
          {suggestion.code || "Empty"}
        </li>
      ))}

      {showNoMatches && (
        <li
          className={`${MENU_ITEM} ${DROPDOWN_MUTED}`}
          role="option"
          aria-disabled="true"
          aria-selected="false"
        >
          No matching values
        </li>
      )}

      {isLoading && hasOptions && (
        <li className={`${MENU_ITEM} ${MENU_STATUS}`} role="status">
          Refreshing values…
        </li>
      )}
    </ul>,
    document.body,
  );
}

export default LookupSuggestionList;
