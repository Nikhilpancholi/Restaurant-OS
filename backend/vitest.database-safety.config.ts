import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: [],
    include: ["tests/database-safety/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30000,
  },
});
