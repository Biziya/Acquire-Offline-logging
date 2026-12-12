/*
 * Raw Litho looks lookup codes up in an index built once per list
 * (findListCode / isListedCode) instead of scanning the list for every cell.
 * Save, import and paste checked each code that way: 2.5 s at 20,000 rows
 * with 300-code lists.
 *
 * The index must answer exactly as the old scan did, including the awkward
 * lists: the same code twice in different cases (the first one wins), codes
 * with spaces around them, empty or missing codes, numbers, and null records.
 */
import { describe, expect, it } from "vitest";
import type { LookupRecord } from "../src/types/domain";
import { findListCode, isListedCode } from "../src/pages/RawLitho/rawLithoValidation";
import { normalizeLookupCode } from "../src/components/dataTable/lookupOptions";

// The scans the index replaced (rawLithoValidation.ts, rawLithoClipboard.ts).
const scanFind = (records: readonly LookupRecord[], property: string, value: unknown) =>
  records.find((record) => normalizeLookupCode(record?.[property]) === normalizeLookupCode(value))?.[property];
const scanSome = (records: readonly LookupRecord[], property: string, value: unknown) =>
  records.some((record) => normalizeLookupCode(record?.[property]) === normalizeLookupCode(value));

function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

const CODES: unknown[] = ["01M", "01m", " 01M ", "0-C", "GnRd", "gnrd", "", " ", 3, "3", null, undefined, "Ox", "OX "];

describe("lookup index", () => {
  it("answers as the old scan did", () => {
    let compared = 0;
    for (let seed = 1; seed <= 300; seed += 1) {
      const next = random(seed);
      const pick = () => CODES[Math.floor(next() * CODES.length)];
      const records = Array.from({ length: Math.floor(next() * 12) }, () =>
        next() < 0.05 ? (null as unknown as LookupRecord) : next() < 0.1 ? {} : { code: pick() },
      ) as LookupRecord[];

      for (const value of CODES) {
        expect(findListCode(records, "code", value), `seed ${seed} ${String(value)}`).toBe(
          scanFind(records, "code", value),
        );
        if (normalizeLookupCode(value)) {
          expect(isListedCode(records, "code", value)).toBe(scanSome(records, "code", value));
        }
        compared += 1;
      }
    }
    expect(compared).toBe(300 * CODES.length);
  });

  it("keeps separate answers for two code properties of the same list", () => {
    const records: LookupRecord[] = [{ a: "X1", b: "Y1" }];
    expect(findListCode(records, "a", "x1")).toBe("X1");
    expect(findListCode(records, "b", "x1")).toBeUndefined();
    expect(findListCode(records, "b", "y1")).toBe("Y1");
  });

  it("builds a new index for a new list", () => {
    expect(isListedCode([{ code: "A" }], "code", "a")).toBe(true);
    expect(isListedCode([{ code: "B" }], "code", "a")).toBe(false);
  });
});
