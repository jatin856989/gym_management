import { defineConfig } from "vitest/config";


export default defineConfig({
  cacheDir: process.env.VITEST_CACHE_DIR,
  test: {
    projects: [
      { test: { name: "unit", include: ["tests/*.test.ts"] } },
      { test: { name: "integration", include: ["tests/integration/*.test.ts"], globalSetup: ["tests/db-setup.ts"], testTimeout: 20_000, hookTimeout: 20_000 } },
    ],
  },
});
