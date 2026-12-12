import { defineConfig } from "vitest/config";

// `npm run perf`: timings for docs/perf-baseline.md. `npm run perf:check`: the
// slow-down check CI runs (perf/scaling.check.ts). Both stay out of `npm run
// check` (the default config only picks up *.test.ts / *.test.tsx), where
// tests run in parallel and skew timings.
export default defineConfig({
  test: {
    environment: "node",
    include: ["perf/**/*.perf.ts", "perf/**/*.check.ts"],
    testTimeout: 600_000,
    // One file at a time so the timings are not competing for the CPU.
    fileParallelism: false,
  },
});
