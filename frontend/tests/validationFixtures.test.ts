/*
 * Runs the shared upload validation cases (shared/validation-fixtures) against
 * the Upload Data page's validator. The backend runs the same file against
 * UploadDataValidator.cs (UploadDataValidatorFixtureTests), so the page and the
 * server cannot drift apart: a case that one accepts and the other rejects
 * fails one of the two test suites.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { RAW_LITHO_LOOKUPS } from "../src/services/rawLithoLookupConfig";
import {
  validateUploadDocument,
  type UploadLookups,
} from "../src/pages/UploadData/uploadDataValidation";
import type { LookupData } from "../src/types/domain";

interface FixtureCase {
  name: string;
  document?: Record<string, unknown>;
  rows: unknown[];
  lookups?: Record<string, string[]> | null;
  errorRows: number[];
  blocks: boolean;
}

interface Fixtures {
  baseDocument: Record<string, unknown>;
  baseRow: Record<string, unknown>;
  defaultLookups: Record<string, string[]>;
  cases: FixtureCase[];
}

// Read from disk: the file sits outside the Vite root, which Vite will not
// import. Tests run from frontend/.
const fixtures = JSON.parse(
  readFileSync(resolve("../shared/validation-fixtures/upload-cases.json"), "utf8"),
) as Fixtures;

function toUploadLookups(lists: Record<string, string[]> | null): UploadLookups {
  if (!lists) return { records: {}, state: {} };

  const records: LookupData = {};
  const state: UploadLookups["state"] = {};
  for (const lookup of RAW_LITHO_LOOKUPS) {
    records[lookup.fieldKey] = (lists[lookup.fieldKey] ?? []).map((code) => ({
      [lookup.codeProperty]: code,
    }));
    state[lookup.fieldKey] = "ready";
  }
  return { records, state };
}

function buildDocument(fixtureCase: FixtureCase) {
  return {
    ...fixtures.baseDocument,
    ...fixtureCase.document,
    rows: fixtureCase.rows.map((row) =>
      row !== null && typeof row === "object" ? { ...fixtures.baseRow, ...row } : row,
    ),
  };
}

describe("shared upload validation cases (Upload Data page)", () => {
  it.each(fixtures.cases.map((fixtureCase) => [fixtureCase.name, fixtureCase] as const))(
    "%s",
    (_, fixtureCase) => {
      const lookups = toUploadLookups(
        fixtureCase.lookups === undefined ? fixtures.defaultLookups : fixtureCase.lookups,
      );
      const result = validateUploadDocument(buildDocument(fixtureCase), lookups);

      const errorRows = result.rowStatus.flatMap((status, index) =>
        status === "error" ? [index + 1] : [],
      );
      expect(errorRows).toEqual(fixtureCase.errorRows);
      expect(result.hasBlockingErrors).toBe(fixtureCase.blocks);
    },
  );
});
