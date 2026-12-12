import type { LookupDefinition, LookupRecord } from "../../types/domain";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  handleCellNavigation,
  isClearCellRequest,
  markKeyAsHandled,
} from "./tableNavigation";
import { CELL_INPUT } from "../dataTableStyles";
import LookupSuggestionList from "./LookupSuggestionList";
import {
  getOptions,
  getSuggestions,
  normalizeLookupCode,
  toInputValue,
  type LookupOption,
} from "./lookupOptions";
import { useAnchoredMenuStyle } from "../useAnchoredMenuStyle";
import { removeWhitespace } from "../../utils/format";

interface LookupAutocompleteProps {
  rowIndex: number;
  // Only what the cell uses, so other pages can pass their own lists.
  lookup: Omit<LookupDefinition, "fieldKey"> & { fieldKey?: string };
  records: readonly LookupRecord[];
  value: string;
  onValueChange: (value: string) => void;
  isEnabled: boolean;
  isLoading: boolean;
  error: string;
  isCompact?: boolean;
  isRequired?: boolean;
  // Extra data-* attributes for the input (Upload Data finds cells by them).
  inputData?: Record<`data-${string}`, string | number>;
  /*
   * Upload Data: when no list could be loaded (server down, nothing saved on
   * this PC), the cell stays editable and saves what is typed instead of
   * locking. Validation reports such codes as not checked.
   */
  allowUnlistedCodes?: boolean;
}

const LOOKUP_OPEN_EVENT = "raw-litho-lookup-open";

const CELL_ERROR =
  "absolute top-[calc(100%+2px)] left-1 z-10 rounded-sm bg-rl-danger-soft px-[5px] py-0.5 text-[0.75rem] whitespace-nowrap text-rl-danger";

function LookupAutocomplete({
  rowIndex,
  lookup,
  records,
  value,
  onValueChange,
  isEnabled,
  isLoading,
  error,
  isCompact = false,
  isRequired = false,
  inputData,
  allowUnlistedCodes = false,
}: LookupAutocompleteProps) {
  const generatedId = useId();
  const instanceId = `lookup-${generatedId}`;
  const suggestionListId = `${instanceId}-list`;
  const validationId = `${instanceId}-validation`;
  const loadErrorId = `${instanceId}-load-error`;
  const inputRef = useRef<HTMLInputElement>(null);
  // Set when Tab has just accepted a match, so the blur it causes does not
  // judge the stale typed text before the new value arrives.
  const acceptedOnTab = useRef(false);
  // null: table navigation; a list index: explicit option selection (F2).
  const [optionIndex, setOptionIndex] = useState<number | null>(null);
  const [query, setQuery] = useState(() => toInputValue(value));
  const [isOpen, setIsOpen] = useState(false);
  const [showAllOptions, setShowAllOptions] = useState(false);
  const [showInvalidSelection, setShowInvalidSelection] = useState(false);

  const options = getOptions(records, lookup.codeProperty);

  const exactOption = useMemo(() => {
    const normalizedQuery = normalizeLookupCode(query);
    return options.find((option) => normalizeLookupCode(option.code) === normalizedQuery);
  }, [options, query]);

  const suggestions = useMemo(
    () => getSuggestions(options, query, showAllOptions),
    [options, query, showAllOptions],
  );

  // Empty stays first; Enter confirms the closest typed match.
  const selectedIndex = exactOption ? suggestions.indexOf(exactOption) : -1;
  const defaultIndex = showAllOptions || !query.trim()
    ? Math.max(0, selectedIndex)
    : suggestions.length > 1 ? 1 : -1;
  const highlightedIndex = optionIndex ?? defaultIndex;
  const highlightedSuggestion = suggestions[highlightedIndex] ?? null;

  // No list to pick from, but typing is allowed: a plain text cell.
  const isFreeEntry = allowUnlistedCodes && !isLoading && options.length === 0;
  const isDisabled = !isEnabled || (!isLoading && options.length === 0 && !isFreeEntry);
  const showSuggestions = isOpen && isEnabled && !isFreeEntry;

  /*
   * A new saved value (picked, pasted, undone) replaces the typed text. Done
   * while rendering, not in an effect, so the cell never shows the old text
   * for one update first (React: "adjusting state when a prop changes").
   */
  const [shownValue, setShownValue] = useState(value);
  if (value !== shownValue) {
    setShownValue(value);
    setQuery(toInputValue(value));
    setShowInvalidSelection(false);
  }

  // Only an open list listens, so thousands of closed cells add no listeners.
  useEffect(() => {
    if (!isOpen) return undefined;

    function closeWhenAnotherLookupOpens(event: Event) {
      if (event instanceof CustomEvent && event.detail !== instanceId) {
        setIsOpen(false);
      }
    }

    window.addEventListener(LOOKUP_OPEN_EVENT, closeWhenAnotherLookupOpens);
    return () =>
      window.removeEventListener(
        LOOKUP_OPEN_EVENT,
        closeWhenAnotherLookupOpens,
      );
  }, [instanceId, isOpen]);

  const getAnchor = useCallback(() => inputRef.current, []);
  const menuStyle = useAnchoredMenuStyle(showSuggestions, getAnchor);

  function openDropdown() {
    window.dispatchEvent(
      new CustomEvent(LOOKUP_OPEN_EVENT, { detail: instanceId }),
    );
    setIsOpen(true);
  }

  function commitValue(nextValue: string) {
    if (nextValue !== value) onValueChange(nextValue);
  }

  function selectSuggestion(suggestion: LookupOption) {
    setOptionIndex(null);
    setQuery(suggestion.code);
    setIsOpen(false);
    setShowInvalidSelection(false);
    commitValue(suggestion.code);
  }

  function handleQueryChange(event: React.ChangeEvent<HTMLInputElement>) {
    // Codes never contain spaces: typed or pasted spaces are dropped.
    const nextQuery = removeWhitespace(event.target.value);
    if (nextQuery === query) return;

    if (
      (lookup.maxLength && nextQuery.length > lookup.maxLength) ||
      (lookup.isInputAllowed && !lookup.isInputAllowed(nextQuery))
    ) {
      return;
    }

    setOptionIndex(null);
    setShowAllOptions(false);
    setQuery(nextQuery);
    openDropdown();
    setShowInvalidSelection(false);

    // Clearing is explicit; a new non-empty code stays a draft until confirmed.
    if (nextQuery === "") commitValue("");
  }

  function clearCellValue() {
    setOptionIndex(null);
    setQuery("");
    setShowInvalidSelection(false);
    openDropdown();
    commitValue("");
  }

  function finishEditing() {
    if (acceptedOnTab.current) {
      acceptedOnTab.current = false;
      setOptionIndex(null);
      setIsOpen(false);
      return;
    }

    if (isFreeEntry) {
      commitValue(query.trim());
      setQuery(query.trim());
      setShowInvalidSelection(false);
      setIsOpen(false);
      return;
    }

    // A fully typed code that is in the list is saved, as the list spells it
    // (clicking away keeps "26C"). Unmatched text stays for validation but is
    // never saved.
    if (query.trim() && exactOption) {
      setQuery(exactOption.code);
      setShowInvalidSelection(false);
      commitValue(exactOption.code);
      setOptionIndex(null);
      setIsOpen(false);
      return;
    }

    const invalid = Boolean(query.trim());
    setShowInvalidSelection(invalid);
    if (!invalid) setQuery(toInputValue(value));
    setOptionIndex(null);
    setIsOpen(false);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    // Alt + Tab belongs entirely to Windows; modified editing keys stay native.
    if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;

    if (isClearCellRequest(event)) {
      event.preventDefault();
      clearCellValue();
      return;
    }

    // Without a list, Enter, Tab and F2 are table keys; leaving the cell
    // saves the typed code (finishEditing).
    if (isFreeEntry && (event.key === "Enter" || event.key === "Tab" || event.key === "F2")) return;

    if (event.key === "Escape") {
      setOptionIndex(null);
      setQuery(toInputValue(value));
      setShowInvalidSelection(false);
      setIsOpen(false);
      return;
    }

    if (event.key === "F2") {
      event.preventDefault();
      markKeyAsHandled(event);
      openDropdown();
      setOptionIndex(Math.max(0, highlightedIndex));
      return;
    }

    // F2 explicitly switches vertical arrows from table to option navigation.
    if (optionIndex !== null && !event.shiftKey &&
        (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      markKeyAsHandled(event);
      setOptionIndex(Math.max(0, Math.min(suggestions.length - 1,
        optionIndex + (event.key === "ArrowDown" ? 1 : -1))));
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      markKeyAsHandled(event);
      if (isOpen && highlightedSuggestion) selectSuggestion(highlightedSuggestion);
      else if (!isOpen) {
        openDropdown();
        setOptionIndex(Math.max(0, defaultIndex));
      }
      return;
    }

    /*
     * Tab accepts the highlighted option like Enter does, then moves on: the
     * closest match for typed text ("bla" -> "black"), or the option browsed
     * to with F2. A fully typed code ("26C", "5Y6/4") is accepted as typed,
     * even when another option sorts first. Unmatched text is kept for
     * validation, as before.
     */
    if (event.key === "Tab" && optionIndex === null && query.trim() !== "" && exactOption) {
      // Already the saved value: nothing to accept.
      if (exactOption.code !== value) {
        acceptedOnTab.current = true;
        selectSuggestion(exactOption);
      }
    } else if (event.key === "Tab" && isOpen && highlightedSuggestion &&
        (optionIndex !== null ||
          (query.trim() !== "" && !exactOption && highlightedSuggestion.code !== ""))) {
      acceptedOnTab.current = true;
      selectSuggestion(highlightedSuggestion);
    }

    // Other navigation never accepts a highlighted option or changes the value.
    handleCellNavigation(event);
  }

  let placeholder = "";
  // A bare ellipsis fits the narrow lookup cells (CA, OM, PY…) unclipped.
  if (isLoading && options.length === 0) placeholder = "…";
  // A failed lookup shows no "Unavailable" label in every row; the reason is
  // kept for screen readers through aria-describedby.
  else if (error && options.length === 0) placeholder = "";
  else if (options.length === 0) placeholder = isFreeEntry ? "" : "No values";

  function handleFocus() {
    acceptedOnTab.current = false;
    setOptionIndex(null);

    setQuery(toInputValue(value));
    setShowInvalidSelection(false);
    setShowAllOptions(true);
    openDropdown();
  }

  const dropdown = showSuggestions ? (
    <LookupSuggestionList
      id={suggestionListId}
      style={menuStyle}
      suggestions={suggestions}
      highlightedIndex={highlightedIndex}
      value={value}
      isLoading={isLoading}
      hasOptions={options.length > 0}
      showNoMatches={!isLoading && suggestions.length === 1 && Boolean(query.trim()) && !showAllOptions}
      onSelect={selectSuggestion}
    />
  ) : null;

  return (
    <div className="relative h-full min-w-0">
      <input
        ref={inputRef}
        {...inputData}
        className={`peer ${CELL_INPUT} ${isCompact ? "px-[9px]" : "px-[13px]"}`}
        type="text"
        role="combobox"
        value={query}
        placeholder={placeholder}
        autoComplete="off"
        maxLength={lookup.maxLength}
        inputMode={lookup.inputMode}
        pattern={lookup.inputMode === "numeric" ? "[0-9]*" : undefined}
        disabled={isDisabled}
        aria-label={`${lookup.label}, row ${rowIndex + 1}`}
        aria-autocomplete="list"
        aria-description="Enter or Tab picks a value. F2 then arrow keys to browse. Escape closes the list."
        aria-expanded={showSuggestions}
        aria-controls={suggestionListId}
        aria-activedescendant={
          showSuggestions && highlightedSuggestion
            ? `${suggestionListId}-option-${highlightedIndex}`
            : undefined
        }
        aria-describedby={
          error && options.length === 0
            ? loadErrorId
            : showInvalidSelection
              ? validationId
              : undefined
        }
        aria-invalid={showInvalidSelection}
        required={isRequired}
        onChange={handleQueryChange}
        onFocus={handleFocus}
        onClick={() => {
          // Selecting an option keeps input focus, so a later click cannot
          // rely on another focus event. Reset only when reopening the menu.
          if (!isOpen) handleFocus();
        }}
        onBlur={finishEditing}
        onKeyDown={handleKeyDown}
      />

      {!isDisabled && !isFreeEntry && (
        <span
          className={`pointer-events-none absolute top-1/2 flex -translate-y-1/2 transition-transform duration-120 ${
            isCompact ? "right-px w-[7px]" : "right-[3px] w-[9px]"
          } ${
            showSuggestions
              ? "rotate-180 text-rl-navy"
              : "text-rl-text-muted peer-hover:text-rl-navy"
          }`}
          aria-hidden="true"
          data-open={showSuggestions ? "true" : "false"}
        >
          <svg className="h-auto w-full" viewBox="0 0 10 6" focusable="false">
            <path
              d="M1 1.5 5 5l4-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      )}

      {dropdown}

      {showInvalidSelection && (
        <span id={validationId} className={CELL_ERROR}>
          Select a valid value
        </span>
      )}

      {error && options.length === 0 && (
        <span id={loadErrorId} className="sr-only">
          {error}
        </span>
      )}
    </div>
  );
}

export default LookupAutocomplete;
