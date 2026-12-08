import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Route handlers against a real, migrated Postgres (CI's db job, or the local
// docker database in CLAUDE.md). DATABASE_URL must be the app_rw_login role.
export default defineConfig({
  resolve: {
    alias: { "next/font/google": fileURLToPath(new URL("./test/stubs/googleFonts.ts", import.meta.url)), "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    include: ["test/db/**/*.test.ts"],
    environment: "node",
    fileParallelism: false,
  },
});
