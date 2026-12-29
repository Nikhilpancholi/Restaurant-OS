import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["./tests/security/setup.ts"],
    include: ["tests/security/**/*.test.ts", "tests/auth-rate-limit.test.ts"],
    fileParallelism: false,
    testTimeout: 30000,
  },
});
