/*
 * What a dropdown cell lists (components/dataTable/lookupOptions.ts): the
 * distinct codes of its list, and for typed text the closest matches.
 */
import { describe, expect, it } from "vitest";
import { getOptions, getSuggestions } from "../src/components/dataTable/lookupOptions";

const codes = (list: { code: string }[]) => list.map((option) => option.code);

describe("getOptions", () => {
  it("keeps each code once, trimmed, in list order, and skips empty or non-text codes", () => {
    const records = [
      { code: " 26C " }, { code: "26c" }, { code: "black" }, { code: "" }, { code: 3 }, {}, { code: "Blue" },
    ];
    expect(codes(getOptions(records, "code"))).toEqual(["26C", "black", "Blue"]);
  });

  it("builds the list once per records array and code property", () => {
    const records = [{ a: "X", b: "Y" }];
    expect(getOptions(records, "a")).toBe(getOptions(records, "a"));
    expect(codes(getOptions(records, "b"))).toEqual(["Y"]);
  });
});

describe("getSuggestions", () => {
  const options = ["Gn", "dGn", "GnRd", "Bl", "lGn", "Gnx", "GnY", "Rd"].map((code) => ({ code }));

  it("lists Empty and every option when nothing is typed or the cell was just entered", () => {
    expect(codes(getSuggestions(options, "", false))).toEqual(["", ...codes(options)]);
    expect(codes(getSuggestions(options, "gn", true))).toEqual(["", ...codes(options)]);
  });

  it("ranks exact, then starts with, then contains, each alphabetical, at most five", () => {
    expect(codes(getSuggestions(options, " gn ", false))).toEqual(["", "Gn", "GnRd", "Gnx", "GnY", "dGn"]);
  });

  it("lists only Empty when nothing matches", () => {
    expect(codes(getSuggestions(options, "zz", false))).toEqual([""]);
  });
});
