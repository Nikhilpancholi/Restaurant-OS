import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["./tests/setup.ts"],
    testTimeout: 120000,
    hookTimeout: 120000,
    globals: true,
    fileParallelism: false,
    exclude: [
      "tests/auth-rate-limit.test.ts",
      "tests/security/**/*.test.ts",
      "tests/mariadb-compat*.ts",
      "tests/validation/**/*.test.ts",
      "tests/error/**/*.test.ts",
      "tests/*.integration.test.ts",
      "**/node_modules/**",
      "**/.git/**",
    ],
    include: ["tests/**/*.test.ts"],
  },
});
