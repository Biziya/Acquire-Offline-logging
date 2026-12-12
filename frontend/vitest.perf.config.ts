import { defineConfig } from "vitest/config";

// `npm run perf`: timings for docs/perf-baseline.md. Kept out of `npm run
// check` (the default config only picks up *.test.ts / *.test.tsx).
export default defineConfig({
  test: {
    environment: "node",
    include: ["perf/**/*.perf.ts"],
    testTimeout: 600_000,
    // One file at a time so the timings are not competing for the CPU.
    fileParallelism: false,
  },
});
