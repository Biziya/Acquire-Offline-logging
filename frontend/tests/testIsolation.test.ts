import { describe, expect, it } from "vitest";
import type { RawLithoDocument } from "../src/types/domain";
import { createRawLithoDocument } from "../src/pages/RawLitho/rawLithoHelpers";
import { createSchemaRow } from "../src/types/rawLithoSchema";
import { readRawLithoDraft, writeRawLithoDraft } from "../src/services/IndexDB/rawLithoDraftDb";
import { rawLithoSaveQueue } from "../src/services/IndexDB/rawLithoSaveQueue";

/*
 * The Raw Litho save queue is a module singleton, so it outlives a test.
 * When a test ends while a save is running and a newer edit is staged,
 * flush() hands back the running drain, which writes the newer edit only
 * after the current write: after the next test has already seeded its own
 * draft. The next test then loaded the previous test's rows (peek() serves
 * the staged edit first) and its focus and value assertions failed at
 * random. tests/setup.ts drains the queue after every test; these two tests
 * run in order and fail without that drain.
 */
const KEY = "ISOLATION";
const documentWith = (id: string) =>
  createRawLithoDocument({ drillhole: KEY, rows: [createSchemaRow(id)] });

describe("tests do not share unsaved Raw Litho edits", () => {
  it("ends while a save is running and a newer edit is staged", () => {
    rawLithoSaveQueue.stage(KEY, documentWith("first"));
    void rawLithoSaveQueue.flush(KEY);
    rawLithoSaveQueue.stage(KEY, documentWith("newer"));
    // What unmounting the page does: joins the running drain.
    void rawLithoSaveQueue.flushAll();
    expect(rawLithoSaveQueue.peek(KEY)).toBeDefined();
  });

  it("starts from the draft it seeds, not the previous test's edit", async () => {
    expect(rawLithoSaveQueue.peek(KEY)).toBeUndefined();
    await writeRawLithoDraft(KEY, documentWith("seeded"));
    expect(rawLithoSaveQueue.peek(KEY)).toBeUndefined();
    const stored = (await readRawLithoDraft(KEY)) as RawLithoDocument | null;
    expect(stored?.rows.map((row) => row.id)).toEqual(["seeded"]);
  });
});
