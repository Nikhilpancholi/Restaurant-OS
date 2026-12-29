import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/mariadb-compat.guard.test.ts"],
    fileParallelism: false,
    maxWorkers: 1,
  },
});
