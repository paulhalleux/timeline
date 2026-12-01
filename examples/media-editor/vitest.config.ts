import { defineConfig } from "vitest/config";

const conditions = ["@timeline/source", "module", "node", "development|production"];

export default defineConfig({
  cacheDir: "node_modules/.vite-test",
  resolve: { conditions },
  ssr: { resolve: { conditions } },
  test: { environment: "node", include: ["test/**/*.test.ts"] },
});
