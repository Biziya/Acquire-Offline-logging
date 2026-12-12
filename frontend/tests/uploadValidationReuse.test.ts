/*
 * validateUploadDocument reuses a record's problems while the record and the
 * lookup lists are unchanged (the page re-validates the whole file on every
 * keystroke). The reuse must never change the answer: after any sequence of
 * edits, the result equals a fresh validation with nothing reused.
 *
 * A fresh validation is forced by passing a structurally equal copy of the
 * lookups: the reuse is keyed by the lookups object.
 */
import { describe, expect, it } from "vitest";
import {
  applyCellEdits,
  removeDocumentRows,
  type UploadDocument,
} from "../src/pages/UploadData/uploadDataDocument";
import {
  validateUploadDocument,
  type UploadLookups,
} from "../src/pages/UploadData/uploadDataValidation";
import type { RowField } from "../src/types/domain";

function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

const LOOKUPS: UploadLookups = {
  records: {
    lithoCode: [{ lithoCode: "01M" }, { lithoCode: "0-C" }, { lithoCode: "SS" }],
    colorCode: [{ colourCode: "GnRd" }, { colourCode: "dGn" }, { colourCode: "GRY" }],
    om: [{ omCode: "1" }, { omCode: "2" }],
    omFacies: [{ omFaciesCode: "A" }],
  },
  state: { lithoCode: "ready", colorCode: "ready", om: "ready", omFacies: "ready", redoxCode: "unavailable" },
};

// Values chosen to hit every rule: bad depths, decimals, unknown and
// respelled codes, conditional-rule partners, overlaps and empty cells.
const VALUES: Partial<Record<RowField, readonly string[]>> = {
  lithoFrom: ["0", "5", "10", "10.123", "x", "", "-1", "20"],
  lithoTo: ["5", "10", "12", "20", "", "abc", "10.5"],
  lithoCode: ["01M", "01m", "0-C", "SS", "ZZ", ""],
  colorCode: ["GnRd", "dGn", "GRY", "pink", ""],
  om: ["1", "2", "", "9"],
  omFacies: ["A", "", "B"],
  redoxCode: ["OX", "", "R"],
  lithologyComments: ["", "ok", "x".repeat(300)],
  granulo: ["", "3", "12"],
};
const FIELDS = Object.keys(VALUES) as RowField[];

function pick<T>(next: () => number, list: readonly T[]): T {
  return list[Math.floor(next() * list.length)] as T;
}

function makeDocument(next: () => number, count: number): UploadDocument {
  return {
    project: "P1",
    campaign: "C1",
    drillhole: "DH-1",
    created_at: "2026-01-01T00:00:00.000Z",
    modified_at: "2026-01-01T00:00:00.000Z",
    // Valid, touching intervals; about one value in five is random.
    rows: Array.from({ length: count }, (_, index) => {
      const valid: Partial<Record<RowField, string>> = {
        lithoFrom: String(index * 10),
        lithoTo: String(index * 10 + 10),
        lithoCode: "SS",
        colorCode: "GRY",
        om: "1",
        omFacies: "A",
        redoxCode: "OX",
        lithologyComments: "",
        granulo: "3",
      };
      return Object.fromEntries([
        ["id", index + 1],
        ...FIELDS.map((field) => [
          field,
          next() < 0.2 ? pick(next, VALUES[field] ?? [""]) : valid[field],
        ]),
      ]);
    }),
  };
}

const fresh = (document: UploadDocument) =>
  validateUploadDocument(document, structuredClone(LOOKUPS));

describe("validateUploadDocument reuse", () => {
  it("gives the same result as a fresh validation after every edit", () => {
    let compared = 0;
    const seen = new Map<string, number>();
    const note = (kind: string) => seen.set(kind, (seen.get(kind) ?? 0) + 1);
    for (let seed = 1; seed <= 60; seed += 1) {
      const next = random(seed);
      let document = makeDocument(next, 3 + Math.floor(next() * 12));

      for (let step = 0; step < 40; step += 1) {
        const rows = document.rows as unknown[];
        const roll = next();
        if (roll < 0.1 && rows.length > 1) {
          document = removeDocumentRows(document, [Math.floor(next() * rows.length)]);
        } else {
          const field = pick(next, FIELDS);
          document = applyCellEdits(document, [
            {
              rowIndex: Math.floor(next() * rows.length),
              field,
              text: pick(next, VALUES[field] ?? [""]),
            },
          ]);
        }

        const result = validateUploadDocument(document, LOOKUPS);
        expect(result, `seed ${seed} step ${step}`).toEqual(fresh(document));
        result.rowIssues.flat().forEach((issue) => {
          if (!issue) return;
          if (issue.message.startsWith("Interval overlaps")) note("overlap");
          else if (issue.message.includes("not a known code")) note("unknown code");
          else if (issue.message.includes("decimal")) note("decimals");
          else if (issue.severity === "warning") note("warning");
        });
        if (result.rowStatus.includes("valid")) note("valid record");
        compared += 1;
      }
    }
    expect(compared).toBe(2_400);
    // The random edits must reach each kind of problem often.
    for (const kind of ["overlap", "unknown code", "decimals", "warning", "valid record"]) {
      expect(seen.get(kind) ?? 0, kind).toBeGreaterThan(100);
    }
  });

  it("re-checks every record when the lookup lists change", () => {
    // "R" is not in the redox list that loads below.
    const document = applyCellEdits(makeDocument(random(7), 10), [
      { rowIndex: 4, field: "redoxCode", text: "R" },
    ]);
    validateUploadDocument(document, LOOKUPS);
    const loaded: UploadLookups = {
      ...LOOKUPS,
      state: { ...LOOKUPS.state, redoxCode: "ready" },
      records: { ...LOOKUPS.records, redoxCode: [{ redoxCode: "OX" }] },
    };
    expect(validateUploadDocument(document, loaded)).toEqual(
      validateUploadDocument(document, structuredClone(loaded)),
    );
    expect(validateUploadDocument(document, loaded)).not.toEqual(
      validateUploadDocument(document, LOOKUPS),
    );
  });

  it("returns records' problems that later validations cannot change", () => {
    const document = makeDocument(random(3), 6);
    const first = validateUploadDocument(document, LOOKUPS);
    const snapshot = structuredClone(first);
    validateUploadDocument(applyCellEdits(document, [{ rowIndex: 0, field: "lithoFrom", text: "x" }]), LOOKUPS);
    validateUploadDocument(document, LOOKUPS);
    expect(first).toEqual(snapshot);
  });
});
