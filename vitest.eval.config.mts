import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// `npm run eval:uploads -- <folder>`: the upload engine read for real (it
// spends OpenRouter money), scored against what each file should say. Never
// part of `npm test` or CI.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    include: ["test/eval/**/*.eval.ts"],
    environment: "node",
    testTimeout: 15 * 60 * 1000,
  },
});
