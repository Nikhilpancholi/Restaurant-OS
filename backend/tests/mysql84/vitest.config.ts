import { defineConfig } from "vitest/config";

// Legacy resets require ROS_E33_RESET_SCHEMA=rose33reset and e33.json in
// the private lab. The combined suite retains its separate recovery history.
const suite = process.env.ROS_E2_SUITE;
if (suite !== "legacy" && suite !== "combined") throw Error("Select an E.2 suite");
export default defineConfig({
  envDir: false,
  test: {
    include: suite === "legacy"
      ? ["order", "kitchen", "billing", "inventory"].map(name => `tests/${name}.integration.test.ts`)
      : ["tests/mysql84/combined.mysql84.ts"],
    setupFiles: ["tests/mysql84/setup.ts"],
    fileParallelism: false,
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});
