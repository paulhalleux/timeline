import { defineConfig } from "vitest/config";

const conditions = ["@timeline/source", "module", "node", "development|production"];

export default defineConfig({
  cacheDir: "node_modules/.vite",
  // The packages are tested from their sources.
  resolve: { conditions },
  ssr: { resolve: { conditions } },
  test: {
    environment: "happy-dom",
    include: ["test/**/*.test.{ts,tsx}"],
    typecheck: { enabled: true, include: ["test/**/*.test-d.ts"], tsconfig: "tsconfig.json" },
  },
});
