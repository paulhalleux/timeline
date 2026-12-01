import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { index: "src/index.ts", kernel: "src/core/index.ts" },
  format: ["esm"],
  platform: "neutral",
  target: "es2022",
  tsconfig: "tsconfig.lib.json",
  dts: true,
  sourcemap: true,
  clean: true,
});
