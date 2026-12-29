import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["./tests/error/setup.ts"],
    include: ["tests/error/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30000,
  },
});
