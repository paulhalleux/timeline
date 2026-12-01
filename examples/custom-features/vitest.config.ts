import { resolve } from "node:path";

import { defineConfig, type Plugin } from "vitest/config";

const CORE_TESTS = resolve(import.meta.dirname, "../../packages/timeline-core/test/features");

/** Gives the package's own tests of features the copies made out of it, instead of its sources. */
const testCopies: Plugin = {
  name: "test-copies",
  enforce: "pre",
  resolveId: (source, importer) =>
    importer?.startsWith(CORE_TESTS) === true && source === "../../src/index.ts"
      ? resolve(import.meta.dirname, "externalized/index.ts")
      : undefined,
};

export default defineConfig({
  cacheDir: "node_modules/.vite",
  plugins: [testCopies],
  test: {
    environment: "node",
    include: ["test/**/*.test.ts", `${CORE_TESTS}/*.test.ts`],
  },
});
