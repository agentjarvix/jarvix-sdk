import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  root: fileURLToPath(new URL("../../", import.meta.url)),
  test: {
    projects: [
      {
        test: {
          name: "sdk",
          root: ".",
          include: ["test/**/*.test.ts"],
          environment: "node",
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
