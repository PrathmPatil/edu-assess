import path from "node:path"
import { defineConfig } from "vitest/config"

const testDatabase =
  "postgresql://pariksha:pariksha@127.0.0.1:5432/pariksha_test"

export default defineConfig({
  test: {
    environment: "node",
    fileParallelism: false,
    globalSetup: ["./tests/global-setup.ts"],
    env: {
      DATABASE_URL: testDatabase,
    },
    testTimeout: 30000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
})
