import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

const alias = { "@": path.resolve(__dirname, "./src") };

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    // No root-level include: all tests belong to exactly one project below.
    projects: [
      {
        plugins: [react()],
        resolve: { alias },
        test: {
          name: "unit",
          environment: "node",
          include: [
            "src/**/*.test.ts",
            "src/**/*.test.tsx",
            "tests/unit/**/*.test.ts",
          ],
        },
      },
      {
        plugins: [react()],
        resolve: { alias },
        test: {
          name: "sql",
          environment: "node",
          // Postgres function tests; require a local Supabase instance
          // (`supabase start`). Run with: npm run test:sql
          include: ["tests/sql/**/*.test.ts"],
        },
      },
    ],
  },
});
