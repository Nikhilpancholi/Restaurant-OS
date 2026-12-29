import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["./tests/validation/setup.ts"],
    include: ["tests/validation/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30000,
  },
});
