import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    clearMocks: true,
    // Above the 10 s async wait in tests/setup.ts, for slow or busy PCs.
    testTimeout: 30_000,
  },
});
