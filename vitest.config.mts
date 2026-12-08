import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Mirrors the "@/*" path alias in tsconfig.json. Tests live under test/ so the
// Next.js router never sees them.
export default defineConfig({
  resolve: {
    alias: { "next/font/google": fileURLToPath(new URL("./test/stubs/googleFonts.ts", import.meta.url)), "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    include: ["test/**/*.test.ts"],
    exclude: [
      // Needs a database: npm run test:db.
      "test/db/**",
      // Engine tests waiting to be rewritten against the new build (test/parked/README.md).
      "test/parked/**",
    ],
    environment: "node",
  },
});
