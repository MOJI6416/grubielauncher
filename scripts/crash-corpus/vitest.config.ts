import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

// Separate from the unit tests: the corpus lives outside the repository and a
// full replay takes minutes, so `npx vitest run` never picks it up.
export default defineConfig({
  resolve: {
    alias: {
      "@": resolve(__dirname, "..", "..", "src"),
      "@renderer": resolve(__dirname, "..", "..", "src", "renderer", "src"),
    },
  },
  test: {
    root: resolve(__dirname, "..", ".."),
    environment: "node",
    include: ["scripts/crash-corpus/*.run.ts"],
    disableConsoleIntercept: true,
    testTimeout: 30 * 60 * 1000,
  },
});
