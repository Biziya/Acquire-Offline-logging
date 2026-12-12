import type { LookupData, RowField } from "../../types/domain";
import { isRecord } from "../../types/validation";
import { columnByKey, columns, DEPTH_FIELDS } from "../../types/rawLithoSchema";
import {
  RAW_LITHO_ALL_LOOKUPS,
  RAW_LITHO_LOOKUPS,
} from "../../services/rawLithoLookupConfig";
import { REQUIRED_COLUMN_KEY_LIST } from "../RawLitho/constants";
import {
  findConditionalRuleIssues,
  hasValue,
  isValidDepth,
} from "../RawLitho/rawLithoValidation";
import { normalizeLookupCode } from "../../components/dataTable/lookupOptions";
import { getDocumentRows, type UploadDocument } from "./uploadDataDocument";

/*
 * Checks an imported (and possibly edited) document before upload, as
 * Constraints.md §10 describes:
 *
 *   error    — missing project / drillhole / rows, a null row, a missing,
 *              empty or non-numeric depth, a non-text value in a text field,
 *              From not below To, an interval that overlaps another (crossing
 *              or the same twice), an unknown lookup code, a broken
 *              conditional rule (§5, codes matched in the list's spelling), or
 *              a value the stored procedure would cut or round (project over
 *              10 characters, drillhole over 20, a code over 20, comments over
 *              254, a depth with more than 2 decimals).
 *   warning  — a required field left empty, a missing campaign or timestamp,
 *              a campaign or timestamp that is not valid (neither is stored),
 *              lookup codes that could not be checked because the lookup data
 *              is unavailable. (Raw Litho's own Save blocks an empty required
 *              field; this page only warns.)
 *
 * The backend (UploadDataValidator.cs) decides the same errors: both run the
 * cases in shared/validation-fixtures/upload-cases.json. Only this page also
 * checks the hidden row fields (corePass, …) for text, which the server drops.
 *
 * Errors block the upload; warnings do not. Pure: no React, no DOM.
 */

type IssueSeverity = "error" | "warning";
export type RowStatus = "valid" | "warning" | "error";

export interface UploadIssue {
  severity: IssueSeverity;
  message: string;
  field?: RowField;
}

type LookupState = "loading" | "ready" | "unavailable";

export interface UploadLookups {
  records: LookupData;
  state: Partial<Record<RowField, LookupState>>;
}

export interface UploadValidation {
  documentIssues: UploadIssue[];
  /* Index-aligned with the rows; undefined for a row with no issues. */
  rowIssues: (readonly UploadIssue[] | undefined)[];
  rowStatus: RowStatus[];
  counts: { total: number; valid: number; warning: number; error: number };
  hasBlockingErrors: boolean;
}

const TEXT_FIELDS = columns
  .map(({ key }) => key)
  .filter((key) => !DEPTH_FIELDS.has(key));

/*
 * What the stored procedure can hold without cutting or rounding a value
 * (UploadDataValidator.cs has the same limits): project varchar(10),
 * drillhole varchar(20), each code varchar(20), comments varchar(254), depths
 * rounded to 2 decimals.
 */
const PROJECT_SIZE = 10;
const DRILLHOLE_SIZE = 20;
const CODE_SIZE = 20;
const COMMENTS_SIZE = 254;
const DEPTH_DECIMALS = 2;

/* The text fields the procedure stores, other than the comments. */
const STORED_CODE_FIELDS: readonly RowField[] = [
  "lithoCode", "colorCode", "redoxCode", "ca", "om", "omFacies", "py", "ox",
  "sedim", "granulo", "hardness",
];

function label(field: RowField) {
  return columnByKey[field].label;
}

/*
 * Per lookup field, each accepted code (normalised) mapped to the list's own
 * spelling; null when the codes cannot be checked.
 */
type LookupCodes = Map<RowField, Map<string, string> | null>;

function buildLookupCodes(lookups: UploadLookups): LookupCodes {
  const codes: LookupCodes = new Map();

  RAW_LITHO_ALL_LOOKUPS.forEach((lookup) => {
    const records =
      lookup.options ??
      (lookups.state[lookup.fieldKey] === "ready"
        ? lookups.records[lookup.fieldKey]
        : undefined);

    codes.set(
      lookup.fieldKey,
      records && records.length > 0
        ? new Map(
            records.map((record) => {
              const code = String(record[lookup.codeProperty] ?? "").trim();
              return [normalizeLookupCode(code), code] as const;
            }),
          )
        : null,
    );
  });

  return codes;
}

function validateMetadata(document: UploadDocument): UploadIssue[] {
  const issues: UploadIssue[] = [];

  for (const [key, name, size] of [
    ["project", "Project", PROJECT_SIZE],
    ["drillhole", "Drillhole", DRILLHOLE_SIZE],
  ] as const) {
    const value = document[key];
    if (typeof value !== "string" || !hasValue(value)) {
      issues.push({ severity: "error", message: `${name} is required.` });
    } else if (value.length > size) {
      issues.push({
        severity: "error",
        message: `${name} must be ${size} characters or fewer.`,
      });
    }
  }

  // Campaign and timestamps are not stored, so a bad one never blocks.
  if (document.campaign === undefined || !hasValue(document.campaign)) {
    issues.push({ severity: "warning", message: "Campaign is missing." });
  } else if (typeof document.campaign !== "string") {
    issues.push({ severity: "warning", message: "Campaign is not text." });
  }

  // Optional creator and last editor (Raw Litho `created_by` / `edited_by`);
  // older files have neither.
  for (const key of ["created_by", "edited_by"] as const) {
    const value = document[key];
    if (value !== undefined && value !== null && typeof value !== "string") {
      issues.push({ severity: "warning", message: `${key} is not text.` });
    }
  }

  for (const key of ["created_at", "modified_at"] as const) {
    const value = document[key];
    if (value === undefined || value === null || value === "") {
      issues.push({ severity: "warning", message: `${key} is missing.` });
    } else if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
      issues.push({
        severity: "warning",
        message: `${key} is not a valid date and time.`,
      });
    }
  }

  if (!Array.isArray(document.rows)) {
    issues.push({ severity: "error", message: "rows must be a list of records." });
  } else if (document.rows.length === 0) {
    issues.push({
      severity: "error",
      message: "rows is empty; at least one record is required.",
    });
  }

  return issues;
}

/* More decimals than the procedure keeps ("12.505"); trailing zeros are fine. */
function hasTooManyDecimals(value: unknown) {
  if (typeof value === "number") {
    const factor = 10 ** DEPTH_DECIMALS;
    return Math.round(value * factor) / factor !== value;
  }
  const decimals = String(value).trim().split(".")[1] ?? "";
  return decimals.replace(/0+$/, "").length > DEPTH_DECIMALS;
}

/*
 * The row with every known code written as its list spells it, so the
 * conditional rules (which match codes exactly) treat "01m" as "01M", as Raw
 * Litho does when it imports the same file.
 */
function withListSpelling(row: Record<string, unknown>, lookupCodes: LookupCodes) {
  // Copied only when a code is respelled: most rows already match the list,
  // and this runs for every row on every edit.
  let canonical: Record<string, unknown> | null = null;
  lookupCodes.forEach((codes, field) => {
    const value = row[field];
    if (!codes || typeof value !== "string") return;
    const listCode = codes.get(normalizeLookupCode(value));
    if (listCode !== undefined && listCode !== value) {
      canonical ??= { ...row };
      canonical[field] = listCode;
    }
  });
  return canonical ?? row;
}

function validateRow(row: unknown, lookupCodes: LookupCodes): UploadIssue[] {
  if (!isRecord(row)) {
    return [{ severity: "error", message: "The record is not an object." }];
  }

  const issues: UploadIssue[] = [];

  DEPTH_FIELDS.forEach((field) => {
    const value = row[field];
    // The server rejects a record without both depths.
    if (value === null || value === undefined) {
      issues.push({ severity: "error", field, message: `${label(field)} is required.` });
      return;
    }
    if (value === "" || (typeof value === "string" && !value.trim())) {
      issues.push({ severity: "error", field, message: `${label(field)} is empty.` });
    } else if (!isValidDepth(value)) {
      issues.push({ severity: "error", field, message: `${label(field)} must be a number.` });
    } else if (hasTooManyDecimals(value)) {
      issues.push({
        severity: "error",
        field,
        message: `${label(field)} must have at most ${DEPTH_DECIMALS} decimal places.`,
      });
    }
  });

  TEXT_FIELDS.forEach((field) => {
    const value = row[field];
    if (value !== null && value !== undefined && typeof value !== "string") {
      issues.push({ severity: "error", field, message: `${label(field)} must be text.` });
    }
  });

  STORED_CODE_FIELDS.forEach((field) => {
    const value = row[field];
    if (typeof value === "string" && value.length > CODE_SIZE) {
      issues.push({
        severity: "error",
        field,
        message: `${label(field)} must be ${CODE_SIZE} characters or fewer.`,
      });
    }
  });

  const comments = row.lithologyComments;
  if (typeof comments === "string" && comments.length > COMMENTS_SIZE) {
    issues.push({
      severity: "error",
      field: "lithologyComments",
      message: `${label("lithologyComments")} must be ${COMMENTS_SIZE} characters or fewer.`,
    });
  }

  if (
    isValidDepth(row.lithoFrom) &&
    isValidDepth(row.lithoTo) &&
    // Same rule as the backend: an interval must have a length.
    Number(row.lithoFrom) >= Number(row.lithoTo)
  ) {
    issues.push({
      severity: "error",
      field: "lithoTo",
      message: "Litho From must be less than Litho To.",
    });
  }

  // The same conditional rules as the Raw Litho page (rawLithoValidation.ts).
  findConditionalRuleIssues(withListSpelling(row, lookupCodes)).forEach(
    ({ field, message }) => {
      issues.push({ severity: "error", field, message });
    },
  );

  lookupCodes.forEach((codes, field) => {
    const value = row[field];
    if (!codes || typeof value !== "string" || !value.trim()) return;
    if (!codes.has(normalizeLookupCode(value))) {
      issues.push({
        severity: "error",
        field,
        message: `${label(field)} "${value}" is not a known code.`,
      });
    }
  });

  REQUIRED_COLUMN_KEY_LIST.forEach((field) => {
    // Depths are checked above, where a missing or empty one is an error.
    if (DEPTH_FIELDS.has(field)) return;
    if (!hasValue(row[field])) {
      issues.push({ severity: "warning", field, message: `${label(field)} is required.` });
    }
  });

  return issues;
}

/*
 * For each record whose interval overlaps another (crossing, contained or the
 * same interval twice), the numbers of the records it overlaps. Touching
 * intervals (0–10 and 10–20) are fine; an interval without a length is
 * reported by its own row and skipped here. Sorted by From, one pass: an
 * interval overlaps when it starts before the furthest To seen so far.
 */
function findOverlappingIntervals(rows: readonly unknown[]) {
  const intervals = rows
    .flatMap((row, index) => {
      if (!isRecord(row)) return [];
      if (!isValidDepth(row.lithoFrom) || !isValidDepth(row.lithoTo)) return [];
      const from = Number(row.lithoFrom);
      const to = Number(row.lithoTo);
      return from < to ? [{ index, from, to }] : [];
    })
    .sort((a, b) => a.from - b.from || a.to - b.to || a.index - b.index);

  const partners = new Map<number, Set<number>>();
  const link = (index: number, other: number) => {
    const set = partners.get(index) ?? new Set<number>();
    set.add(other);
    partners.set(index, set);
  };

  let furthest: (typeof intervals)[number] | undefined;
  for (const interval of intervals) {
    if (furthest && interval.from < furthest.to) {
      link(interval.index, furthest.index);
      link(furthest.index, interval.index);
    }
    if (!furthest || interval.to > furthest.to) furthest = interval;
  }

  return partners;
}

/*
 * The page validates the whole file on every keystroke, but an edit changes
 * one record. A record's own problems depend only on the record and the
 * lookup lists, and an edit replaces the record object (applyCellEdits), so
 * they are kept per record object, per lookups object, and reused. Overlaps
 * depend on the other records and are always found anew.
 *
 * The cached arrays are shared between results: nothing may change them.
 */
const reuse = new WeakMap<
  UploadLookups,
  { lookupCodes: LookupCodes; issuesByRow: WeakMap<object, readonly UploadIssue[]> }
>();

function getReuse(lookups: UploadLookups) {
  let entry = reuse.get(lookups);
  if (!entry) {
    entry = { lookupCodes: buildLookupCodes(lookups), issuesByRow: new WeakMap() };
    reuse.set(lookups, entry);
  }
  return entry;
}

function validateRowReusing(
  row: unknown,
  { lookupCodes, issuesByRow }: ReturnType<typeof getReuse>,
) {
  if (!isRecord(row)) return validateRow(row, lookupCodes);
  let issues = issuesByRow.get(row);
  if (!issues) {
    issues = validateRow(row, lookupCodes);
    issuesByRow.set(row, issues);
  }
  return issues;
}

export function validateUploadDocument(
  document: UploadDocument,
  lookups: UploadLookups,
): UploadValidation {
  const documentIssues = validateMetadata(document);
  const rows = getDocumentRows(document);
  const reused = getReuse(lookups);
  const { lookupCodes } = reused;

  const unchecked = RAW_LITHO_LOOKUPS.filter(
    (lookup) => lookupCodes.get(lookup.fieldKey) === null,
  );
  if (unchecked.length > 0) {
    const loading = unchecked.some(
      (lookup) => lookups.state[lookup.fieldKey] === "loading",
    );
    documentIssues.push({
      severity: "warning",
      message: loading
        ? "Lookup codes loading; not checked yet."
        : "Lookup codes not checked.",
    });
  }

  const rowIssues: (readonly UploadIssue[] | undefined)[] = rows.map((row) => {
    const issues = validateRowReusing(row, reused);
    return issues.length > 0 ? issues : undefined;
  });

  findOverlappingIntervals(rows).forEach((others, index) => {
    const message = `Interval overlaps record ${[...others]
      .sort((a, b) => a - b)
      .map((other) => other + 1)
      .join(", ")}.`;
    rowIssues[index] = [
      ...(rowIssues[index] ?? []),
      { severity: "error", field: "lithoFrom", message },
      { severity: "error", field: "lithoTo", message },
    ];
  });

  const counts = { total: rows.length, valid: 0, warning: 0, error: 0 };
  const rowStatus = rowIssues.map((issues): RowStatus => {
    const status: RowStatus = !issues
      ? "valid"
      : issues.some((issue) => issue.severity === "error")
        ? "error"
        : "warning";
    counts[status] += 1;
    return status;
  });

  return {
    documentIssues,
    rowIssues,
    rowStatus,
    counts,
    hasBlockingErrors:
      counts.error > 0 ||
      documentIssues.some((issue) => issue.severity === "error"),
  };
}
