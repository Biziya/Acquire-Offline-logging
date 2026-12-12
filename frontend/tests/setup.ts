import "@testing-library/jest-dom/vitest";
import "fake-indexeddb/auto";
import { afterEach } from "vitest";
import { cleanup, configure } from "@testing-library/react";

/*
 * The default 1 s waitFor/findBy timeout is too tight when npm run check runs
 * the suite right after tsc and ESLint: adding a row goes through state and
 * fake IndexedDB before focus moves, and the keyboard tests then failed at
 * random. On the GitHub Actions runner (2 cores) a 50-row add took over 3 s,
 * so the limit is 10 s (vitest.config.ts raises the per-test limit to match).
 * This only lengthens how long a failing assertion waits; a passing one still
 * returns as soon as it holds.
 */
configure({ asyncUtilTimeout: 10_000 });

/*
 * Unmount, then let the Raw Litho autosave finish before the next test seeds
 * its draft. The save queue is a module singleton: a test that ends while a
 * save is running and a newer edit is staged has that edit written only after
 * the running write, which under load was after the next test's
 * writeRawLithoDraft. That test then opened the previous test's rows, so its
 * focus and value assertions failed at random (tests/testIsolation.test.ts).
 * One hook, so the order is fixed: Vitest runs separate afterEach hooks in
 * reverse. A save that fails on purpose stays failed (flushAll resolves false).
 * Imported here, not at the top: a static import would load the queue before
 * a test file's vi.mock of the draft database, binding it to the real one.
 */
afterEach(async () => {
  cleanup();
  const { rawLithoSaveQueue } = await import("../src/services/IndexDB/rawLithoSaveQueue");
  await rawLithoSaveQueue.flushAll();
});
