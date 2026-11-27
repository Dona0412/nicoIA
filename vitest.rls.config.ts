import { defineConfig } from "vitest/config";

// Tests de Row Level Security: necesitan Supabase local corriendo (npm run db:start).
export default defineConfig({
  test: {
    include: ["tests/rls/**/*.test.ts"],
    environment: "node",
    // Comparten una sola base de datos: correrlos en serie.
    fileParallelism: false,
    testTimeout: 20_000,
  },
});
