import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // All tests share one Postgres test DB that each file re-seeds.
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
