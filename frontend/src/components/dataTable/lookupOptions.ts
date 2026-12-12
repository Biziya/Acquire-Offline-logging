import type { LookupRecord } from "../../types/domain";

/*
 * What a dropdown cell offers: the distinct codes of a lookup list, and the
 * suggestions for what is typed. Pure, so the cell (LookupAutocomplete) only
 * holds the editing state.
 */

export interface LookupOption {
  code: string;
}

/* At most this many typed-text matches are listed, after Empty. */
const MATCH_LIMIT = 5;

/*
 * A code as compared everywhere: trimmed, lower case. toLowerCase, not
 * toLocaleLowerCase: codes match the same on every PC, as on the server
 * (OrdinalIgnoreCase).
 */
export function normalizeLookupCode(value: unknown) {
  if (value === null || value === undefined) return "";
  return String(value).trim().toLowerCase();
}

export function toInputValue(value: unknown) {
  return value === null || value === undefined ? "" : String(value);
}

/*
 * The distinct codes of one lookup list. Every cell of a column shares the
 * same `records` array, so the list is built once per array and code
 * property, not once per cell (a long drillhole has thousands of cells).
 */
const optionCache = new WeakMap<readonly LookupRecord[], Map<string, LookupOption[]>>();

export function getOptions(records: readonly LookupRecord[], codeProperty: string) {
  let byProperty = optionCache.get(records);
  if (!byProperty) {
    byProperty = new Map();
    optionCache.set(records, byProperty);
  }
  const cached = byProperty.get(codeProperty);
  if (cached) return cached;

  const seen = new Set();
  const options = records.flatMap((record) => {
    const code = record?.[codeProperty];
    const normalizedCode = normalizeLookupCode(code);

    if (typeof code !== "string" || !normalizedCode || seen.has(normalizedCode))
      return [];
    seen.add(normalizedCode);
    return [{ code: code.trim() }];
  });
  byProperty.set(codeProperty, options);
  return options;
}

function getMatchRank(code: string, normalizedQuery: string) {
  const normalizedCode = normalizeLookupCode(code);

  if (normalizedCode === normalizedQuery) return 0;
  if (normalizedCode.startsWith(normalizedQuery)) return 1;
  if (normalizedCode.includes(normalizedQuery)) return 2;
  return null;
}

/*
 * The list under the cell, Empty first. The whole list when nothing is typed
 * (or the cell was just entered); otherwise the closest matches: exact, then
 * starts with, then contains, each alphabetical.
 */
export function getSuggestions(
  options: readonly LookupOption[],
  query: string,
  showAllOptions: boolean,
): LookupOption[] {
  const normalizedQuery = normalizeLookupCode(query);

  if (showAllOptions || !normalizedQuery) return [{ code: "" }, ...options];

  const matches = options
    .map((option) => ({ option, rank: getMatchRank(option.code, normalizedQuery) }))
    .filter((entry): entry is { option: LookupOption; rank: number } => entry.rank !== null)
    .sort(
      (first, second) =>
        first.rank - second.rank || first.option.code.localeCompare(second.option.code),
    )
    .slice(0, MATCH_LIMIT)
    .map(({ option }) => option);
  return [{ code: "" }, ...matches];
}
