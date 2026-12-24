import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** Starts its service once per run, unless its URL already points at a running one. */
const postgresql = fileURLToPath(new URL("../../test/support/postgresql-test-service.ts", import.meta.url));

export default defineConfig({
  root: fileURLToPath(new URL("../../", import.meta.url)),
  test: {
    projects: [
      {
        test: {
          name: "sdk",
          root: ".",
          include: ["test/**/*.test.ts"],
          exclude: ["test/**/*.integration.test.ts"],
          environment: "node",
        },
      },
      {
        test: {
          name: "sdk-postgresql",
          globalSetup: [postgresql],
          root: ".",
          include: ["test/**/*.integration.test.ts"],
          environment: "node",
          hookTimeout: 300000,
          testTimeout: 60000,
        },
      },
      {
        test: {
          name: "typescript-harness",
          root: "config/eslint",
          include: ["test/**/*.test.ts"],
          environment: "node",
          testTimeout: 120000,
        },
      },
    ],
  },
});
