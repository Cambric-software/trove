import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

const alias = { "@": path.resolve(__dirname, "./src") };

export default defineConfig({
  // Root-level plugins and resolve apply to the whole workspace config
  // but NOT to inline projects (Vitest 5 changed the inheritance model).
  plugins: [react()],
  resolve: { alias },
  test: {
    globals: true,
    projects: [
      {
        // extends: false stops Vitest 5 from inheriting root plugins again
        // (which caused the "applied multiple times" warning).
        extends: false,
        resolve: { alias },
        plugins: [react()],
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
        extends: false,
        resolve: { alias },
        plugins: [react()],
        test: {
          name: "sql",
          environment: "node",
          include: ["tests/sql/**/*.test.ts"],
        },
      },
    ],
  },
});
