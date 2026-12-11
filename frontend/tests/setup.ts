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

afterEach(cleanup);
